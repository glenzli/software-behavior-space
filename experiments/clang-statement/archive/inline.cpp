#include <atomic>
#include <limits>
#include <memory>
#include <vector>

static_assert(std::numeric_limits<unsigned int>::digits == 32);
struct SbsStatementPayload {};

class SbsTypedStatementFixture {
public:
    bool collectRetired() {
        if (readers_.load(std::memory_order_seq_cst) == 0)
            retired_.clear();
        return retired_.empty();
    }

private:
    std::atomic<unsigned int> readers_{0};
    std::vector<std::shared_ptr<SbsStatementPayload>> retired_;
};
