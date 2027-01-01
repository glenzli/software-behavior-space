// Test-only readout of the source class; no audio device or product code invoked.
#include <atomic>
#include <cstdint>
#include <memory>
#include <utility>
#include <vector>
#include <optional>
#include <iostream>
#include <sstream>
#include <array>
#include <stdexcept>
#include "echo/audio/playback_stream.hpp"
#define private public
#include "original.hpp"
#undef private

using Stream=echo::audio::PlaybackStream;
struct Fixture {
    // These are retained throughout each trial. No last-owner destruction.
    std::shared_ptr<Stream> a=std::make_shared<Stream>(),b=std::make_shared<Stream>();
    PlaybackSessionHandoff owner;
    std::array<std::optional<PlaybackSessionHandoff::Read>,2> slots;
    int fuel=3;
    char label(Stream* p)const {if(!p)return 'N';if(p==a.get())return 'A';if(p==b.get())return 'B';throw std::runtime_error("unknown pointer");}
    char slot(int i)const {return slots[i]?label(slots[i]->session()):'X';}
    std::string state()const {
        std::ostringstream o;
        o<<"{\"fuel\":"<<fuel<<",\"current\":\""<<label(owner.current_.get())<<"\",\"callback\":\""
         <<label(owner.callback_.load(std::memory_order_seq_cst))<<"\",\"retired\":[";
        bool first=true;
        for(const auto& h:owner.retired_){if(!first)o<<',';first=false;o<<'"'<<label(h.get())<<'"';}
        o<<"],\"readers\":"<<owner.readers_.load(std::memory_order_seq_cst)<<",\"slots\":[\""<<slot(0)<<"\",\""<<slot(1)<<"\"]}";
        return o.str();
    }
    std::string run(int action){
        // Alphabet in lexical order, independently written from actual public API.
        switch(action){
        case 0:case 1:{if(slots[action])throw std::runtime_error("already active");slots[action].emplace(owner);return "null";}
        case 2:return owner.collectRetired()?"true":"false";
        case 3:case 4:{if(!slots[action-3])throw std::runtime_error("not acquired");return std::string("\"")+slot(action-3)+"\"";}
        case 5:case 6:case 7:{if(fuel<=0)throw std::runtime_error("fuel");fuel--;return owner.publish(action==5?a:action==6?b:std::shared_ptr<Stream>{})?"true":"false";}
        case 8:case 9:{if(!slots[action-8])throw std::runtime_error("not acquired");slots[action-8].reset();return "null";}
        default:throw std::runtime_error("unknown trial input");
        }
    }
};
int main(){
    int count;
    while(std::cin>>count){
        if(count<1||count>128)return 2;
        Fixture f;std::string before,after,answer;
        for(int i=0;i<count;i++){int action;if(!(std::cin>>action))return 3;before=f.state();answer=f.run(action);after=f.state();}
        std::cout<<"{\"before\":"<<before<<",\"after\":"<<after<<",\"out\":"<<answer<<"}\n";
    }
}
