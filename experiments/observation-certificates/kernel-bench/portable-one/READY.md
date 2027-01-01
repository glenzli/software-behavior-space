# Portable small correctness revision (static only)
This folder is isolated from the original sealed benchmark plan and the
permission-denied `time -l` attempt. The kernel, exact JS source adapter,
oracle, and input are byte copies of the prior accepted static artifacts.
The original runner and denied evidence remain preserved; no old binary
may be reused.

A new root-exclusive grant is necessary before invoking:
```
python3 portable-verify.py --approved-window --compile --verify-one
```
One compile only, ordinary direct local rustc subprocess, explicit installed
sysroot/SDK/linker; timeout 60s; source/fixture/adapter hashes checked
before and after. Version is gathered with a direct local five-second
call. One 992-byte seeded synthetic power fixture n=70, length 3, 168
listed edges, mixed duplicate/missing edges and cross-word padding.
Original JS, timestamp-instrumented JS, compact JS and new Rust result
must be exactly equal, and independently verified by the column-based
oracle and prior frozen digest. No test cases are generated, no perf
option exists. Each of the four runs has ten-second timeout.

The wrapper uses Python ordinary subprocess timeout and monotonic elapsed
wall time, plus reported internal phases. It does NOT use time -l,
sysctl, ps, resource.getrusage, process-group introspection or privileged
kill; no attempt to obtain denied information. Process-tree RSS is NOT
available or enforced; this is not a memory benchmark. The tiny
fixture's admitted sizes and compiler timeout bound work but do not
guarantee RSS. Root controls the exclusive resource window. If this
lack of RSS is unacceptable, do not run. Direct failure/timeout or
output mismatch stops immediately; no automatic retry. The one-attempt
receipt records phase, exact direct process return values/argv, elapsed
time, compiler version, source/binary/output SHA256 and acceptance
only upon exact oracle parity. The standard subprocess timeout acts on
its own spawned direct child, not the process tree. Input is synthetic,
no app or network or Cargo or shared repository writes or Git.

This is one-case candidate mechanism parity, NOT a performance result,
not parity for the full fixture suite, not distance-kernel acceptance,
not an application claim. A separate later root grant would be needed
for the rest of the correctness/performance plan.
