#include <atomic>
#include <limits>
#include <memory>
#include <vector>

static_assert(std::numeric_limits<unsigned int>::digits == 32);
struct SbsStatementPayload {};

class SbsTypedStatementFixture {
public:
    bool collectRetired() {
        const unsigned int r = readers_.load(std::memory_order_seq_cst);
        const bool wasEmpty = retired_.empty();
        if (r == 0)
            retired_.clear();
        return wasEmpty;
    }

private:
    std::atomic<unsigned int> readers_{0};
    std::vector<std::shared_ptr<SbsStatementPayload>> retired_;
};
