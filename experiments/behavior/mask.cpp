#include "edit_ai_mask_prompt_state.hpp"
#include <cmath>
#include <iostream>
#include <limits>
#include <string>

using namespace shadow::desktop;
using U = std::uint64_t;
using R = AiMaskPromptMutationResult;

static std::string mutation(R r) {
    switch (r) {
    case R::Applied: return "Applied";
    case R::Busy: return "Busy";
    case R::Empty: return "Empty";
    case R::PointLimitReached: return "PointLimitReached";
    case R::InvalidPoint: return "InvalidPoint";
    case R::GenerationExhausted: return "GenerationExhausted";
    }
    std::abort();
}

static std::string token(std::optional<U> x) { return x ? std::to_string(*x) : "-"; }

static std::string points(const std::vector<AiMaskPromptPoint>& ps) {
    std::string s;
    for (const auto& p : ps) {
        if (p == AiMaskPromptPoint{0, 1}) s += 'P';
        else if (p == AiMaskPromptPoint{0.5, 0.25, AiMaskPromptPolarity::Background}) s += 'Q';
        else std::abort();
    }
    return s;
}

static std::string act(EditAiMaskPromptState& state, char key, U initial) {
    switch (key) {
    case 'P': return mutation(state.append_point({0, 1}));
    case 'Q': return mutation(state.append_point({0.5, 0.25, AiMaskPromptPolarity::Background}));
    case 'J': return mutation(state.append_point({NAN, 0}));
    case 'T': return mutation(state.append_point({1, INFINITY}));
    case 'H': return mutation(state.append_point({1.01, 1}));
    case 'G': return mutation(state.append_point({-0.1, 1}));
    case 'Y': return mutation(state.append_point({0, -0.1}));
    case 'Z': return mutation(state.append_point({0, 1.01}));
    case 'U': return mutation(state.undo_point());
    case 'K': return mutation(state.clear_points());
#ifndef EARLY
    case 'I': return mutation(state.invalidate_selection());
#endif
    case 'X': return token(state.reset_context());
    case 'C': return token(state.cancel_active_request());
    case 'A': case 'N': case 'B': case '0': case 'M': {
        const U id = key=='0' ? 0 : key=='M' ? std::numeric_limits<U>::max() : key=='B' ? 2 : 1;
#ifdef EARLY
        const auto r = state.begin_request(id);
#else
        const auto r = state.begin_request(id, key!='N');
#endif
        if (!r) return "-";
        return std::to_string(r->job_token) + "/" + std::to_string(r->generation) + "/" + points(r->points);
    }
    case 'F': case 'D': case 'W': case 'V': {
        const U id = key=='F' ? state.active_job_token().value_or(1) : key=='W' ? 2 : 1;
        const U g = key=='D' ? initial : key=='V' ? 2 : state.generation();
        const auto r = state.complete_request(id,g);
        return r==AiMaskPromptCompletion::Current ? "Current" : "Stale";
    }
    default: std::abort();
    }
}

int main() {
    std::string word;
    while (std::cin >> word) {
        EditAiMaskPromptState state;
        const U initial = state.generation();
        for (const auto key : word) {
            std::cout << act(state,key,initial) << ':' << state.generation() << ':'
                      << token(state.active_job_token()) << ':' << state.busy() << ':'
                      << points(state.points()) << ';';
        }
        std::cout << '\n';
    }
}
