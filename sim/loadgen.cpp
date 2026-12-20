// Dawr load generator.
//
// Fires N concurrent ticket requests at the API, measures the latency
// distribution and proves the number dispenser never hands out a duplicate.
//
// Build:  make            (or: g++ -O2 -std=c++17 -pthread -o build/loadgen loadgen.cpp)
// Run:    ./build/loadgen --host 127.0.0.1 --port 3000 --service 1 --count 200 --concurrency 50
//
// The built-in HTTP client is plain TCP (http://). If libcurl is installed you
// can build with -DUSE_CURL to target an https:// deployment as well.

#include <arpa/inet.h>
#include <netdb.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstring>
#include <iostream>
#include <mutex>
#include <set>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

#ifdef USE_CURL
#include <curl/curl.h>
#endif

using Clock = std::chrono::steady_clock;

struct Options {
  std::string host = "127.0.0.1";
  int port = 3000;
  int service = 1;
  int count = 200;
  int concurrency = 50;
};

struct Result {
  bool ok = false;
  int status = 0;
  double ms = 0;
  std::string code;
};

static std::string extract(const std::string &body, const std::string &key) {
  const std::string needle = "\"" + key + "\":\"";
  auto pos = body.find(needle);
  if (pos == std::string::npos) return "";
  pos += needle.size();
  auto end = body.find('"', pos);
  if (end == std::string::npos) return "";
  return body.substr(pos, end - pos);
}

#ifndef USE_CURL
static Result postTicket(const Options &opt, int index) {
  Result r;
  auto t0 = Clock::now();

  int fd = ::socket(AF_INET, SOCK_STREAM, 0);
  if (fd < 0) return r;

  sockaddr_in addr{};
  addr.sin_family = AF_INET;
  addr.sin_port = htons(static_cast<uint16_t>(opt.port));
  if (::inet_pton(AF_INET, opt.host.c_str(), &addr.sin_addr) != 1) {
    ::close(fd);
    return r;
  }
  if (::connect(fd, reinterpret_cast<sockaddr *>(&addr), sizeof(addr)) < 0) {
    ::close(fd);
    return r;
  }

  std::ostringstream body;
  body << "{\"serviceId\":" << opt.service << ",\"source\":\"MOBILE\",\"name\":\"cpp-" << index << "\"}";
  const std::string payload = body.str();

  std::ostringstream req;
  req << "POST /api/tickets HTTP/1.1\r\n"
      << "Host: " << opt.host << ":" << opt.port << "\r\n"
      << "Content-Type: application/json\r\n"
      << "Content-Length: " << payload.size() << "\r\n"
      << "Connection: close\r\n\r\n"
      << payload;
  const std::string raw = req.str();

  size_t sent = 0;
  while (sent < raw.size()) {
    ssize_t n = ::send(fd, raw.data() + sent, raw.size() - sent, 0);
    if (n <= 0) {
      ::close(fd);
      return r;
    }
    sent += static_cast<size_t>(n);
  }

  std::string response;
  char buffer[8192];
  while (true) {
    ssize_t n = ::recv(fd, buffer, sizeof(buffer), 0);
    if (n <= 0) break;
    response.append(buffer, static_cast<size_t>(n));
  }
  ::close(fd);

  r.ms = std::chrono::duration<double, std::milli>(Clock::now() - t0).count();
  if (response.rfind("HTTP/1.", 0) == 0) {
    auto sp = response.find(' ');
    if (sp != std::string::npos) r.status = std::atoi(response.c_str() + sp + 1);
  }
  r.ok = (r.status == 201);
  r.code = extract(response, "code");
  return r;
}
#else
static size_t writeCb(void *contents, size_t size, size_t nmemb, void *userp) {
  static_cast<std::string *>(userp)->append(static_cast<char *>(contents), size * nmemb);
  return size * nmemb;
}

static Result postTicket(const Options &opt, int index) {
  Result r;
  CURL *curl = curl_easy_init();
  if (!curl) return r;
  std::string body = "{\"serviceId\":" + std::to_string(opt.service) + ",\"source\":\"MOBILE\",\"name\":\"cpp-" + std::to_string(index) + "\"}";
  std::string out;
  std::string url = "https://" + opt.host + "/api/tickets";
  struct curl_slist *headers = nullptr;
  headers = curl_slist_append(headers, "Content-Type: application/json");
  curl_easy_setopt(curl, CURLOPT_URL, url.c_str());
  curl_easy_setopt(curl, CURLOPT_POSTFIELDS, body.c_str());
  curl_easy_setopt(curl, CURLOPT_HTTPHEADER, headers);
  curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, writeCb);
  curl_easy_setopt(curl, CURLOPT_WRITEDATA, &out);
  curl_easy_setopt(curl, CURLOPT_TIMEOUT, 30L);
  auto t0 = Clock::now();
  CURLcode rc = curl_easy_perform(curl);
  r.ms = std::chrono::duration<double, std::milli>(Clock::now() - t0).count();
  if (rc == CURLE_OK) {
    long status = 0;
    curl_easy_getinfo(curl, CURLINFO_RESPONSE_CODE, &status);
    r.status = static_cast<int>(status);
    r.ok = (status == 201);
    r.code = extract(out, "code");
  }
  curl_slist_free_all(headers);
  curl_easy_cleanup(curl);
  return r;
}
#endif

static double percentile(std::vector<double> values, double p) {
  if (values.empty()) return 0;
  std::sort(values.begin(), values.end());
  size_t idx = static_cast<size_t>(std::ceil(p / 100.0 * values.size()));
  if (idx > 0) idx--;
  return values[std::min(idx, values.size() - 1)];
}

int main(int argc, char **argv) {
  Options opt;
  for (int i = 1; i < argc; i++) {
    std::string flag = argv[i];
    auto next = [&](int fallback) { return (i + 1 < argc) ? std::atoi(argv[++i]) : fallback; };
    if (flag == "--host" && i + 1 < argc) opt.host = argv[++i];
    else if (flag == "--port") opt.port = next(opt.port);
    else if (flag == "--service") opt.service = next(opt.service);
    else if (flag == "--count") opt.count = next(opt.count);
    else if (flag == "--concurrency") opt.concurrency = next(opt.concurrency);
    else if (flag == "--help") {
      std::cout << "usage: loadgen [--host H] [--port P] [--service ID] [--count N] [--concurrency C]\n";
      return 0;
    }
  }
  if (opt.concurrency < 1) opt.concurrency = 1;

#ifdef USE_CURL
  curl_global_init(CURL_GLOBAL_DEFAULT);
#endif

  std::vector<Result> results(static_cast<size_t>(opt.count));
  std::atomic<int> cursor{0};
  auto started = Clock::now();

  auto worker = [&]() {
    while (true) {
      int index = cursor.fetch_add(1);
      if (index >= opt.count) return;
      results[static_cast<size_t>(index)] = postTicket(opt, index);
    }
  };

  std::vector<std::thread> threads;
  for (int i = 0; i < opt.concurrency; i++) threads.emplace_back(worker);
  for (auto &t : threads) t.join();

  double wallMs = std::chrono::duration<double, std::milli>(Clock::now() - started).count();

  std::vector<double> latencies;
  std::set<std::string> codes;
  int ok = 0, errors = 0;
  for (const auto &r : results) {
    if (r.ok) {
      ok++;
      latencies.push_back(r.ms);
      if (!r.code.empty()) codes.insert(r.code);
    } else {
      errors++;
    }
  }

  int duplicates = ok - static_cast<int>(codes.size());
  double sum = 0;
  for (double v : latencies) sum += v;

  std::cout << "{\n"
            << "  \"requests\": " << opt.count << ",\n"
            << "  \"concurrency\": " << opt.concurrency << ",\n"
            << "  \"ok\": " << ok << ",\n"
            << "  \"errors\": " << errors << ",\n"
            << "  \"uniqueCodes\": " << codes.size() << ",\n"
            << "  \"duplicates\": " << duplicates << ",\n"
            << "  \"wallMs\": " << std::llround(wallMs) << ",\n"
            << "  \"rps\": " << (wallMs > 0 ? std::llround(opt.count / (wallMs / 1000.0)) : 0) << ",\n"
            << "  \"avgMs\": " << std::llround(latencies.empty() ? 0 : sum / latencies.size()) << ",\n"
            << "  \"p50Ms\": " << std::llround(percentile(latencies, 50)) << ",\n"
            << "  \"p95Ms\": " << std::llround(percentile(latencies, 95)) << ",\n"
            << "  \"p99Ms\": " << std::llround(percentile(latencies, 99)) << ",\n"
            << "  \"maxMs\": " << std::llround(percentile(latencies, 100)) << "\n"
            << "}\n";

#ifdef USE_CURL
  curl_global_cleanup();
#endif

  if (duplicates != 0 || errors != 0) {
    std::cerr << "FAIL: duplicates=" << duplicates << " errors=" << errors << "\n";
    return 1;
  }
  std::cout << "PASS: " << opt.count << " requests, 0 duplicate ticket numbers\n";
  return 0;
}
