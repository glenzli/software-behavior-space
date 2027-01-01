#include "ast-wrapper.cpp"
#include <cassert>
#include <cstdint>
#include <iostream>
#include <tuple>
using S=shadow::desktop::EditRawFoundationState;
using Phase=shadow::desktop::EditRawFoundationPhase;
using Acceptance=shadow::desktop::EditRawFoundationJobAcceptance;
template<class T> auto snapshot(const T& x) {
    // All public state observations. The AST verifier, not this projection,
    // checks full private-field frame (including raw runtime_available_).
    return std::tuple{x.active(),x.runtime_known(),x.runtime_available(),x.recipe_enabled(),
        x.materialized_ready(),x.job_busy(),x.cancellation_requested(),x.can_start_job(),
        x.context_generation(),x.active_job_token(),static_cast<unsigned>(x.phase()),x.completed_basis_points()};
}
template<class T> T active_epoch(std::uint64_t token=77) {
    T x;
    (void)x.reset_context(true,false);
    auto g=x.context_generation();
    assert(x.complete_probe(g,true));
    assert(x.begin_job(token,g));
    return x;
}
bool named_job(unsigned p){ return p>=3 && p<=9; }
bool terminal(unsigned p){return p>=6 && p<=9;}
int main(){
    unsigned statusCases=0, validStatus=0, terminalStatuses=0, staleStatuses=0;
    for(bool priorCancel:{false,true})for(unsigned n=0;n<256;n++)
        for(bool generationMatch:{false,true}) for(bool tokenMatch:{false,true})
        for(std::uint16_t incoming:{std::uint16_t{0},std::uint16_t{12345},std::uint16_t{65535}})
        for(bool cancel:{false,true}){
            auto x=active_epoch<S>(); const auto g=x.context_generation();
            assert(x.accept_job_status(77,g,Phase::Running,12345,priorCancel)==Acceptance::Active);
            auto before=snapshot(x);
            const auto result=x.accept_job_status(tokenMatch?77:78,generationMatch?g:0,static_cast<Phase>(n),incoming,cancel);
            const bool allowed=tokenMatch&&generationMatch&&named_job(n);
            if(!allowed){
                assert(result==Acceptance::Stale);
                assert(snapshot(x)==before); ++staleStatuses;
            }else{
                auto expected=before;
                std::get<10>(expected)=n;
                std::get<11>(expected)=std::max(std::uint16_t{12345},incoming);
                std::get<6>(expected)=priorCancel||cancel;
                if(terminal(n)){
                    assert(result==Acceptance::Terminal);
                    std::get<5>(expected)=false; std::get<9>(expected)=std::nullopt;
                    std::get<7>(expected)=true;
                    if(n==6)std::get<4>(expected)=true;
                    ++terminalStatuses;
                    assert(snapshot(x)==expected);
                    auto terminalState=snapshot(x);
                    assert(x.accept_job_status(77,g,Phase::Ready,65535,true)==Acceptance::Stale);
                    assert(!x.fail_active_job(77,g));assert(snapshot(x)==terminalState);
                }else{assert(result==Acceptance::Active);assert(snapshot(x)==expected);}
                ++validStatus;
            }
            ++statusCases;
        }
    unsigned noJobCases=0;
    for(bool active:{false,true})for(unsigned p:{0u,4u,6u,255u})for(bool generationMatch:{false,true})for(bool tokenMatch:{false,true}){
        S x;(void)x.reset_context(active,false);
        const auto g=x.context_generation();auto before=snapshot(x);
        const auto generation=generationMatch?g:0;
        const auto ticket=tokenMatch?0u:77u;
        assert(x.accept_job_status(ticket,generation,static_cast<Phase>(p),65535,true)==Acceptance::Stale);
        assert(!x.fail_active_job(ticket,generation));assert(snapshot(x)==before);++noJobCases;
    }
    unsigned failCases=0,failSuccesses=0;
    for(bool cancelled:{false,true})for(bool gm:{false,true})for(bool tm:{false,true}){
        auto x=active_epoch<S>();auto g=x.context_generation();
        assert(x.accept_job_status(77,g,Phase::Running,12345,cancelled)==Acceptance::Active);
        auto expected=snapshot(x);const bool accepted=gm&&tm;
        assert(x.fail_active_job(tm?77:78,gm?g:0)==accepted);
        if(accepted){
            std::get<5>(expected)=false;std::get<7>(expected)=true;
            std::get<9>(expected)=std::nullopt;std::get<10>(expected)=cancelled?8u:9u;++failSuccesses;
        }
        assert(snapshot(x)==expected);++failCases;
    }
    // Controlled reinitialization with reused token. Old generation is
    // distinct, so the original rejects without changing the new job.
    auto original=active_epoch<S>();const auto previous=original.context_generation();
    (void)original.reset_context(true,false);const auto current=original.context_generation();
    assert(current!=previous);assert(original.complete_probe(current,true));assert(original.begin_job(77,current));
    const auto originalBefore=snapshot(original);
    assert(original.accept_job_status(77,previous,Phase::Ready,500,false)==Acceptance::Stale);
    assert(snapshot(original)==originalBefore);
    using M=shadow_mutant::desktop::EditRawFoundationState;
    using MP=shadow_mutant::desktop::EditRawFoundationPhase;
    using MA=shadow_mutant::desktop::EditRawFoundationJobAcceptance;
    auto mutant=active_epoch<M>();const auto old=mutant.context_generation();
    (void)mutant.reset_context(true,false);const auto now=mutant.context_generation();
    assert(now!=old);assert(mutant.complete_probe(now,true));assert(mutant.begin_job(77,now));
    assert(mutant.accept_job_status(77,old,MP::Ready,500,false)==MA::Terminal);
    assert(!mutant.job_busy()&&mutant.materialized_ready()&&mutant.completed_basis_points()==500);
    std::cout<<"{\"statusCases\":"<<statusCases<<",\"validStatus\":"<<validStatus
      <<",\"staleStatuses\":"<<staleStatuses<<",\"terminalStatuses\":"<<terminalStatuses
      <<",\"noJobCases\":"<<noJobCases<<",\"failCases\":"<<failCases
      <<",\"failSuccesses\":"<<failSuccesses<<",\"originalOldGenerationRejected\":true,\"mutantOldGenerationConsumedCurrent\":true}\n";
}
