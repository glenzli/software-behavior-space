// Laboratory composition. No service restart or callback order is assumed
// reachable in the desktop UI. R replaces ONLY the allocation epoch.
#include "edit_ai_mask_prompt_state.hpp"
#include <cstdint>
#include <iostream>
#include <string>
#include <cstdlib>
using namespace shadow::desktop;
using U = std::uint64_t;
extern "C" void sbs_seed(U);
extern "C" U sbs_issue();
extern "C" U sbs_latest();

int main() {
    U previous;
    std::string word;
    while (std::cin >> previous >> word) {
        sbs_seed(previous);
        EditAiMaskPromptState state;
        U token = 0, generation = 0;
        for (char op : word) {
            char event = '-';
            switch (op) {
            case 'A': {
                if (state.busy()) std::abort();
                const U next = sbs_issue();
                if (!next) { event = 'E'; break; }
                const auto start = state.begin_request(next, true);
                if (!start) std::abort();
                if (!token) {
                    token = start->job_token;
                    generation = start->generation;
                }
                event = 'A';
                break;
            }
            case 'F':
                if (!state.busy()) std::abort();
                event = state.complete_request(*state.active_job_token(), state.generation()) ==
                    AiMaskPromptCompletion::Current ? 'Y' : 'N';
                break;
            case 'D':
                event = state.complete_request(token, generation) == AiMaskPromptCompletion::Current ? 'Y' : 'N';
                break;
            case 'C':
                event = state.cancel_active_request().has_value() ? 'C' : '-';
                break;
            case 'X':
                event = state.reset_context().has_value() ? 'X' : '-';
                break;
            case 'S': event = sbs_issue() ? 'S' : 'E'; break;
            case 'R':
                if (state.busy()) std::abort();
                sbs_seed(0);
                break;
            default: std::abort();
            }
            std::cout << event << ':' << sbs_latest() << ':' << state.generation()
                      << ':' << state.active_job_token().value_or(0) << ';';
        }
        std::cout << '\n';
    }
}
