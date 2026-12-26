// Dawr scheduler simulator.
//
// Discrete-event model of one service with K counters, Poisson arrivals and
// realistic service times. It runs the same policy the server implements and
// compares it against plain FIFO, so the effect of priority + aging on average
// and p95 waiting time is measured instead of claimed.
//
// Build:  make
// Run:    ./build/scheduler_sim --tickets 20000 --counters 3

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <iostream>
#include <random>
#include <string>
#include <vector>

struct Ticket {
  int id = 0;
  double arrive = 0;
  int priority = 0;  // 0 normal, 20 special case, 40 urgent
  double start = 0;
  double wait = 0;
};

enum class Policy { FIFO, PriorityOnly, PriorityAging };

struct Stats {
  double avg = 0;
  double p50 = 0;
  double p95 = 0;
  double p99 = 0;
  double max = 0;
  int starved = 0;
};

static Stats summarise(std::vector<double> waits) {
  Stats s;
  if (waits.empty()) return s;
  std::sort(waits.begin(), waits.end());
  double sum = 0;
  for (double w : waits) sum += w;
  s.avg = sum / waits.size();
  auto at = [&](double p) {
    size_t idx = static_cast<size_t>(std::ceil(p / 100.0 * waits.size()));
    if (idx > 0) idx--;
    return waits[std::min(idx, waits.size() - 1)];
  };
  s.p50 = at(50);
  s.p95 = at(95);
  s.p99 = at(99);
  s.max = waits.back();
  for (double w : waits) {
    if (w > s.avg * 3) s.starved++;
  }
  return s;
}

static double scoreOf(const Ticket &t, double now, double agingWindow) {
  double waited = now - t.arrive;
  int tiers = agingWindow > 0 ? static_cast<int>(std::floor(waited / agingWindow)) : 0;
  int aging = std::min(tiers * 10, 60);
  return t.priority + aging;
}

static std::vector<Ticket> simulate(Policy policy, int ticketCount, int counters,
                                    double meanInterArrival, double meanService,
                                    double specialShare, double urgentShare,
                                    double agingWindow, unsigned seed) {
  std::mt19937 rng(seed);
  std::exponential_distribution<double> arrival(1.0 / meanInterArrival);
  std::exponential_distribution<double> service(1.0 / meanService);
  std::uniform_real_distribution<double> uniform(0.0, 1.0);

  std::vector<Ticket> tickets;
  tickets.reserve(ticketCount);
  double clock = 0;
  for (int i = 0; i < ticketCount; i++) {
    clock += arrival(rng);
    Ticket t;
    t.id = i;
    t.arrive = clock;
    double roll = uniform(rng);
    t.priority = roll < urgentShare ? 40 : (roll < urgentShare + specialShare ? 20 : 0);
    tickets.push_back(t);
  }

  std::vector<double> freeAt(counters, 0.0);
  std::vector<bool> done(ticketCount, false);
  std::vector<Ticket> finished;
  finished.reserve(ticketCount);
  int served = 0;

  while (served < ticketCount) {
    double nextFree = *std::min_element(freeAt.begin(), freeAt.end());
    double now = nextFree;

    int best = -1;
    double bestScore = -1;
    for (int i = 0; i < ticketCount; i++) {
      if (done[i] || tickets[i].arrive > now) continue;
      if (policy == Policy::FIFO) {
        if (best == -1 || tickets[i].arrive < tickets[best].arrive) best = i;
        continue;
      }
      double score = (policy == Policy::PriorityOnly)
                         ? tickets[i].priority
                         : scoreOf(tickets[i], now, agingWindow);
      if (best == -1 || score > bestScore ||
          (score == bestScore && tickets[i].arrive < tickets[best].arrive)) {
        best = i;
        bestScore = score;
      }
    }
    if (best == -1) {
      double nextArrival = 1e18;
      for (int i = 0; i < ticketCount; i++) {
        if (!done[i] && tickets[i].arrive > now) nextArrival = std::min(nextArrival, tickets[i].arrive);
      }
      if (nextArrival > 1e17) break;
      for (auto &f : freeAt) {
        if (f < nextArrival) f = nextArrival;
      }
      continue;
    }

    int counter = static_cast<int>(std::min_element(freeAt.begin(), freeAt.end()) - freeAt.begin());
    Ticket t = tickets[best];
    t.start = now;
    t.wait = now - t.arrive;
    done[best] = true;
    freeAt[counter] = now + service(rng);
    finished.push_back(t);
    served++;
  }
  return finished;
}

static void report(const char *name, const std::vector<Ticket> &tickets) {
  std::vector<double> waits;
  std::vector<double> urgent, special, normal;
  waits.reserve(tickets.size());
  for (const auto &t : tickets) {
    waits.push_back(t.wait);
    if (t.priority >= 40) urgent.push_back(t.wait);
    else if (t.priority >= 20) special.push_back(t.wait);
    else normal.push_back(t.wait);
  }
  Stats s = summarise(waits);
  Stats u = summarise(urgent);
  Stats sp = summarise(special);
  Stats no = summarise(normal);
  std::cout << "  " << name << "\n"
            << "    all     avg " << std::llround(s.avg) << "s | p95 " << std::llround(s.p95)
            << "s | p99 " << std::llround(s.p99) << "s | max " << std::llround(s.max) << "s\n"
            << "    urgent  avg " << std::llround(u.avg) << "s | p95 " << std::llround(u.p95)
            << "s | max " << std::llround(u.max) << "s\n"
            << "    special avg " << std::llround(sp.avg) << "s | p95 " << std::llround(sp.p95)
            << "s | max " << std::llround(sp.max) << "s\n"
            << "    normal  avg " << std::llround(no.avg) << "s | p95 " << std::llround(no.p95)
            << "s | max " << std::llround(no.max) << "s | over 30 min: "
            << static_cast<int>(std::count_if(normal.begin(), normal.end(), [](double w) { return w > 1800; }))
            << "\n";
}

int main(int argc, char **argv) {
  int ticketCount = 20000;
  int counters = 3;
  double meanInterArrival = 90.0;
  double meanService = 150.0;
  double specialShare = 0.15;
  double urgentShare = 0.05;
  double agingWindow = 300.0;
  unsigned seed = 7;

  for (int i = 1; i < argc; i++) {
    std::string flag = argv[i];
    if (flag == "--tickets" && i + 1 < argc) ticketCount = std::atoi(argv[++i]);
    else if (flag == "--counters" && i + 1 < argc) counters = std::atoi(argv[++i]);
    else if (flag == "--arrival" && i + 1 < argc) meanInterArrival = std::atof(argv[++i]);
    else if (flag == "--service" && i + 1 < argc) meanService = std::atof(argv[++i]);
    else if (flag == "--aging" && i + 1 < argc) agingWindow = std::atof(argv[++i]);
    else if (flag == "--seed" && i + 1 < argc) seed = static_cast<unsigned>(std::atoi(argv[++i]));
    else if (flag == "--help") {
      std::cout << "usage: scheduler_sim [--tickets N] [--counters K] [--arrival SEC] [--service SEC] [--aging SEC] [--seed N]\n";
      return 0;
    }
  }

  double utilisation = (meanService) / (meanInterArrival * counters);
  std::cout << "Dawr scheduler simulation\n"
            << "  tickets " << ticketCount << " | counters " << counters
            << " | arrival every " << meanInterArrival << "s"
            << " | service " << meanService << "s"
            << " | utilisation " << std::llround(utilisation * 100) << "%\n"
            << "  special cases " << std::llround(specialShare * 100) << "%"
            << " | urgent " << std::llround(urgentShare * 100) << "%"
            << " | aging window " << agingWindow << "s\n\n";

  report("FIFO (no priority)",
         simulate(Policy::FIFO, ticketCount, counters, meanInterArrival, meanService,
                  specialShare, urgentShare, agingWindow, seed));
  report("Priority only (no aging)",
         simulate(Policy::PriorityOnly, ticketCount, counters, meanInterArrival, meanService,
                  specialShare, urgentShare, agingWindow, seed));
  report("Priority + aging (Dawr)",
         simulate(Policy::PriorityAging, ticketCount, counters, meanInterArrival, meanService,
                  specialShare, urgentShare, agingWindow, seed));
  return 0;
}
