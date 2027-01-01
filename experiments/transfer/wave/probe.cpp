#include "prepared_pcm_reader.hpp"

#include <array>
#include <atomic>
#include <bit>
#include <chrono>
#include <filesystem>
#include <fstream>
#include <functional>
#include <future>
#include <iostream>
#include <stdexcept>
#include <string_view>
#include <thread>
#include <vector>

using namespace echo::audio;

namespace {
constexpr unsigned header = 44;
constexpr unsigned frames = 8;
constexpr unsigned stereo24 = 6;

std::vector<std::byte> waveform(unsigned bits) {
    const int scale = 1 << (bits - 1);
    const std::array<int, 16> samples = {
        0, 1, -1, -scale, scale - 1, 0, scale / 2, -scale / 2,
        -17, 37, 256, -257, 513, -1023, -31, 63,
    };
    std::vector<std::byte> pcm;
    const auto label = [&](std::string_view value) {
        for (unsigned char ch : value)
            pcm.push_back(static_cast<std::byte>(ch));
    };
    const auto little = [&](std::uint32_t value, unsigned count) {
        for (unsigned i = 0; i < count; ++i)
            pcm.push_back(static_cast<std::byte>((value >> (8 * i)) & 255));
    };
    const auto frame_bytes = bits / 4;
    label("RIFF"); little(36 + frames * frame_bytes, 4);
    label("WAVEfmt "); little(16, 4); little(1, 2); little(2, 2);
    little(48000, 4); little(48000 * frame_bytes, 4);
    little(frame_bytes, 2); little(bits, 2);
    label("data"); little(frames * frame_bytes, 4);
    for (const int sample : samples)
        little(static_cast<std::uint32_t>(sample), bits / 8);
    return pcm;
}

void row(std::string_view suite, std::string_view op) {
    std::cout << "{\"case\":\"" << suite << "\",\"op\":\"" << op << '"';
}

void put(std::ofstream& stream, std::span<const std::byte> bytes, std::size_t begin, std::size_t end) {
    stream.seekp(static_cast<std::streamoff>(begin));
    stream.write(reinterpret_cast<const char*>(bytes.data() + begin), end - begin);
    stream.flush();
    if (!stream)
        throw std::runtime_error("cannot write probe input");
}

void make_file(std::string_view suite, const std::vector<std::byte>& bytes, std::size_t end) {
    std::ofstream file(std::string{suite} + ".wav", std::ios::binary);
    put(file, bytes, 0, end);
    row(suite, "write");
    std::cout << ",\"begin\":0,\"end\":" << end << "}\n";
}

template<typename T>
void print_file_bytes(const T& timing) {
    if constexpr (requires { timing.file_bytes; })
        std::cout << timing.file_bytes;
    else
        std::cout << "null";
}

struct Reading {
    std::string_view result = "ok";
    std::size_t count = 0;
    std::vector<float> buffer;
    PreparedPcmTiming timing;
};

Reading read(PreparedPcmReader& reader, unsigned samples, std::function<bool()> cancelled = {}) {
    Reading record;
    record.buffer.assign(samples, 2.0F);
    try {
        record.count = reader.read(
            record.buffer, {.cancelled = std::move(cancelled), .prepared_pcm_timing = &record.timing}
        );
    } catch (const OfflineRenderCancelled&) {
        record.result = "cancelled";
    } catch (const std::runtime_error& error) {
        if (!std::string_view(error.what()).starts_with("cannot read prepared PCM source at frame "))
            throw;
        record.result = "short-read";
    }
    return record;
}

void print_read(std::string_view suite, unsigned bits, std::string_view mode, const Reading& reading,
                bool gate_entered = false) {
    row(suite, "read");
    std::cout << ",\"capacitySamples\":" << reading.buffer.size() << ",\"mode\":\"" << mode
              << "\",\"gateEntered\":" << (gate_entered ? "true" : "false")
              << ",\"result\":\"" << reading.result << "\",\"frames\":" << reading.count
              << ",\"samples\":[";
    for (std::size_t i = 0; i < reading.count * 2; ++i) {
        if (i) std::cout << ',';
        std::cout << static_cast<int>(reading.buffer[i] * (1 << (bits - 1)));
    }
    std::cout << "],\"sampleBits\":[";
    for (std::size_t i = 0; i < reading.count * 2; ++i) {
        if (i) std::cout << ',';
        std::cout << std::bit_cast<std::uint32_t>(reading.buffer[i]);
    }
    bool tail_intact = true;
    for (std::size_t i = reading.count * 2; i < reading.buffer.size(); ++i)
        tail_intact &= reading.buffer[i] == 2.0F;
    std::cout << "],\"tailIntact\":" << (tail_intact ? "true" : "false")
              << ",\"retainedBytes\":" << reading.timing.retained_bytes << ",\"fileBytes\":";
    print_file_bytes(reading.timing);
    std::cout << "}\n";
}

std::unique_ptr<PreparedPcmReader> open(std::string_view suite, bool progressive = false,
                                        const std::shared_ptr<PreparedPcmSource>& source = {}) {
    std::unique_ptr<PreparedPcmReader> reader;
    std::string_view result;
    try {
        reader = PreparedPcmReader::open(std::string{suite} + ".wav", source, {});
        result = reader ? "ok" : "fallback";
    } catch (const std::runtime_error& error) {
        if (std::string_view(error.what()) != "truncated prepared PCM source")
            throw;
        result = "truncated";
    }
    row(suite, "open");
    std::cout << ",\"progressive\":" << (progressive ? "true" : "false")
              << ",\"result\":\"" << result << "\"}\n";
    return reader;
}

void seek(std::string_view suite, PreparedPcmReader& reader, unsigned frame) {
    reader.seek(frame);
    row(suite, "seek");
    std::cout << ",\"frame\":" << frame << "}\n";
}

void complete(std::string_view suite, unsigned bits) {
    auto bytes = waveform(bits);
    make_file(suite, bytes, bytes.size());
    auto reader = open(suite);
    if (!reader) throw std::runtime_error("canonical input was rejected");
    print_read(suite, bits, "direct", read(*reader, 3));
    print_read(suite, bits, "direct", read(*reader, 0));
    print_read(suite, bits, "direct", read(*reader, 6));
    seek(suite, *reader, 7);
    print_read(suite, bits, "direct", read(*reader, 6));
    print_read(suite, bits, "direct", read(*reader, 2));
    seek(suite, *reader, 99);
    print_read(suite, bits, "direct", read(*reader, 2));
}

template<typename Action>
Reading gated_read(PreparedPcmReader& reader, Action at_gate) {
    std::promise<void> entered;
    auto gate = entered.get_future();
    std::atomic<bool> stop = false;
    std::thread worker;
    try {
        std::packaged_task<Reading()> task([&] {
            bool first = true;
            return read(reader, 2, [&] {
                if (first) {
                    first = false;
                    entered.set_value();
                    return false;
                }
                return stop.load();
            });
        });
        auto result = task.get_future();
        worker = std::thread(std::move(task));
        if (gate.wait_for(std::chrono::seconds(2)) != std::future_status::ready)
            throw std::runtime_error("read did not enter its callback gate");
        at_gate(stop);
        if (result.wait_for(std::chrono::seconds(2)) != std::future_status::ready)
            throw std::runtime_error("read did not complete after gate action");
        worker.join();
        return result.get();
    } catch (...) {
        stop.store(true);
        if (worker.joinable()) worker.join();
        throw;
    }
}

void progressive() {
    constexpr std::string_view suite = "progressive24";
    constexpr unsigned bits = 24;
    const auto bytes = waveform(bits);
    auto source = std::make_shared<PreparedPcmSource>("progressive24.wav");
    std::ofstream writer(source->staging_path(), std::ios::binary);
    const auto at = [](unsigned frame) { return header + frame * stereo24; };
    source->retain_startup_frames(4, 2);
    row(suite, "retain");
    std::cout << ",\"firstFrame\":4,\"frameCount\":2}\n";
    const auto write = [&](unsigned begin, unsigned end) {
        put(writer, bytes, begin, end);
        source->retain_bytes(begin, std::span(bytes).subspan(begin, end - begin));
        row(suite, "write");
        std::cout << ",\"begin\":" << begin << ",\"end\":" << end << "}\n";
    };
    const auto prefix = [&](unsigned end) {
        source->publish_bytes(end);
        row(suite, "publish-prefix");
        std::cout << ",\"end\":" << end << "}\n";
    };
    const auto window = [&](unsigned begin, unsigned end) {
        source->publish_window(begin, end);
        row(suite, "publish-window");
        std::cout << ",\"begin\":" << begin << ",\"end\":" << end << "}\n";
    };
    write(0, at(2));
    prefix(at(2));
    write(at(4), at(7));
    window(at(4), at(7));
    auto reader = open(suite, true, source);
    if (!reader) throw std::runtime_error("progressive header was rejected");
    print_read(suite, bits, "direct", read(*reader, 2));
    seek(suite, *reader, 4);
    print_read(suite, bits, "direct", read(*reader, 2));
    print_read(suite, bits, "direct", read(*reader, 4));

    row(suite, "begin-read");
    std::cout << ",\"capacitySamples\":2,\"mode\":\"extend-at-gate\"}\n";
    const auto extended = gated_read(*reader, [&](std::atomic<bool>&) {
        write(at(7), at(8));
        window(at(4), at(8));
    });
    print_read(suite, bits, "extend-at-gate", extended, true);

    const auto stop_after_gate = [](std::atomic<bool>& stop) { stop.store(true); };
    seek(suite, *reader, 2);
    print_read(suite, bits, "cancel-at-gate", gated_read(*reader, stop_after_gate), true);
    write(at(2), at(4));
    prefix(at(4));
    print_read(suite, bits, "cancel-at-gate", gated_read(*reader, stop_after_gate), true);
    writer.close();
    source->finish();
    row(suite, "finish");
    std::cout << "}\n";
    seek(suite, *reader, 6);
    print_read(suite, bits, "direct", read(*reader, 4));
}

void false_publication() {
    constexpr std::string_view suite = "overpublished24";
    const auto bytes = waveform(24);
    make_file(suite, bytes, header + stereo24);
    auto source = std::make_shared<PreparedPcmSource>("overpublished24.wav");
    source->publish_bytes(header + 2 * stereo24);
    row(suite, "publish-prefix");
    std::cout << ",\"end\":" << header + 2 * stereo24 << "}\n";
    auto reader = open(suite, true, source);
    if (!reader) throw std::runtime_error("progressive header was rejected");
    print_read(suite, 24, "direct", read(*reader, 4));
    print_read(suite, 24, "direct", read(*reader, 2));
}
} // namespace

int main() {
    complete("complete16", 16);
    complete("complete24", 24);
    auto bytes = waveform(24);
    bytes[34] = std::byte{32};
    make_file("unsupported", bytes, bytes.size());
    open("unsupported");
    bytes = waveform(24);
    make_file("truncated24", bytes, header + stereo24);
    open("truncated24");
    progressive();
    false_publication();
}
