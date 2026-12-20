CXX ?= g++
CXXFLAGS ?= -O2 -std=c++17 -pthread -Wall -Wextra
BUILD := build

all: $(BUILD)/loadgen $(BUILD)/scheduler_sim

$(BUILD):
	mkdir -p $(BUILD)

$(BUILD)/loadgen: loadgen.cpp | $(BUILD)
	$(CXX) $(CXXFLAGS) -o $@ $<

$(BUILD)/scheduler_sim: scheduler_sim.cpp | $(BUILD)
	$(CXX) $(CXXFLAGS) -o $@ $<

curl: loadgen.cpp | $(BUILD)
	$(CXX) $(CXXFLAGS) -DUSE_CURL -o $(BUILD)/loadgen-curl loadgen.cpp -lcurl

clean:
	rm -rf $(BUILD)

.PHONY: all curl clean
