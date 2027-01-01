# SBS narrow automatic aggregate BIL: local owner slots, mutable referents, transient returned values and alias gates

Dot Astra 6.2 Max, connected Mac, 2027-01-01. Sixth research round. Uses the new Rhythm source inventory from fifth round and extends actual MidiCapture class lowering to sustain(down,timeMs). Original code-formalization and Rhythm repositories read-only; no Git writes, Codex, network, app build, Lean, MIDI device, audio or music rendering. Prior reviewed TypeScript source-only extraction, source SHA and actual scalar AST IR are reused and independently rechecked. Two complete native/independent checker replays byte-identical; scratch generated source removed.

## 1. Source adapter: one actual aggregate mutation, not a whole language implementation

Actual file src/music/midiCapture.ts, pinned source and TypeScript compiler. Field pedal is declared private readonly with initialized array [], type MidiTake['pedal']; local interface MidiTake's pedal element is a required plain record with time:number and down:boolean. From prior AST inventory, pedalDown, startedAt, last and limitMs are typed instance state candidates; position is already independently checked scalar BIL. The new extractor first repeats source inventory and scalar position lowering and checks equality with earlier accepted inventory fields/call edges/IR. Its generic array-record schema extractor visits actual indexed local interface type declaration and element property syntax. No runtime class-wide arbitrary type checker or shape proof.

Actual sustain:
- Same Boolean down returns undefined immediately. Otherwise assign pedalDown.
- On defined startedAt, call actual position(timeMs) inside time field of new elementary record and append record to actual pedal array via push.
- No explicit final return, modeled normal undefined success on fallthrough.

aggregate-tail.mjs supports only syntactically typed direct owner slots, primitive args/guards, calls to explicitly qualified scalar methods, new literal record values with exact field set and types, one-argument direct ordinary array append, undefined return. It lowers full original method automatically, preserving exact UTF-8 source anchors for operators, call and expressions; independent verifier binds imported scalar IR hash and typechecks representation. Prior inventory spans identify owned slot candidates and internal referent, but semantic admission explicitly assumes ordinary receiver/class lookup and standard builtins, dense plain array with unmodified push, successful allocation, no throwing accessor/proxy/unknown dispatch/reentrancy, exact representable integer operations, and state bound 0 ≤ last ≤ limit. Old items may share identity, but this admitted method does not edit them. An outer array alias that a caller can observe is part of an additional observer relation, not a silent frame.

Unknown AST control/alias/call is not success. Five modified AST negative controls refuse computed push, Map wrong receiver, arbitrary callback, duplicate record field, record spread. Actual keys and finish remain UNKNOWN under this aggregate dialect (no full Map/iteration/closure/return-alias semantics). Do not assume lowerable TS syntax implies complete source behavior or product ownership.

## 2. Common relation envelope and precise effect order

The lowering returns Value(undefined, new owner state) with ordered local effect evidence; normal undefined return is explicit, not UNKNOWN or terminal rejection. The admitted current operation has no durable/externally publishing instruction. We impose the following *local* semantic categories:

- owner-local-slot-write(pedalDown, old,new)
- owner-local-slot-write(last, old,new) from qualified scalar position call
- transient-record-value-ready([time,down]) (completion of the temporary typed record expression, not observable allocator event/timing; actual JS allocates object in its language-specific evaluation process)
- owner-local-referent-append(pedal,index,record), the actual array mutation preserving array handle and previous element reference identities.

Array receiver/method lookup precedes argument evaluation (admitted ordinary effect-free binding); evaluate record fields in source order, including qualified position call and local effect; append after successful argument evaluation. Return undefined with owner poststate; transient record remains identity-bearing after publication into this LOCAL container. No durable/IPC/DB effect inferred. A durable-store action needs its own region/atomicity/identity proof, not a renamed append. Owner slot assignment vs mutation through shared referent are different effect kinds; future relation/probe query may observe either or both.

For state S=(pd,started,last,limit,pedal-list), admitted finite exact operation down,t has three cases:

1. down=pd: S identical; no local effect.
2. down≠pd, started absent: set pd; one slot write; other state unchanged.
3. down≠pd, started=s: set pd; qualified scalar computes and writes last'=min(limit,max(last,t−s)); complete fresh typed record(last',down); append to same array, return undefined. Old array prefix elements and their alias classes preserved. The resulting predicate pd=down and bound 0≤last≤limit follow directly in this admitted region. This is composition of actual scalar BIL and append primitive semantics, not a proof of all MidiCapture inputs/reaches.

Order matters even when final state is equal: swapping append (whose nested scalar call writes last) to before pedalDown can compute same owner final fields in this cut but changes ordered journal. Independent checker refuses that variant using the oracle journal. It also refuses removing position effect, forged scalar dependency, missing finite point, and promoting local append to durable/publication. A caller could explicitly forget these effects only via its own established equivalence/observer proof, not by flattening code.

## 3. Independent original source validation

Run actual isolated TS class via original TypeScript compiler+Node ordinary VM context. Structural input box L=0..2, last=0..L, startedAt undefined/0/1, prior/down Boolean, requested time0..3, 5 initial pedal histories: empty; one false record; one true; distinct two records; TWO ARRAY ELEMENTS SHARE ONE EXACT OBJECT. Arrays are original class standard Array in the VM, actual typed element records created with ordinary VM objects. These are finite structural synthetic input choices, not all proven reachable through actual UI. No protected score/music material, audio or external device. Native comparison checks ordinary true poststate, returned undefined, same outer array handle, unchanged held/notes handle and empty counts, old item reference identities exactly retained, new item reference fresh, entire alias partition matched including repeated identity. No universal observer result extrapolation.

**1,440 native cases** exactly independently match typed BIL concrete interpreter and separate arithmetic/original predicate oracle:
- 720 same-down, zero local effects.
- 240 changed before first key, one owner-local-slot write.
- 480 changed after started, two owner slots written + transient record-ready + local referent append.
- 1,440 post-identity checks (including old repeated-alias preservation) agree.

Native fixtures compare actual complete scoped return/post values/identity, not inferred ordered event traces on ordinary receiver. Ordered local journal is derived from AST source evaluation model and verified independently against expected local effect sequence; the native final observation alone would not prove journal order. A separate **explicitly OUTSIDE admission** instrumented diagnostic uses delegating accessors and push wrapper, logs write pedalDown, write last, append in exactly that order. It corroborates this actual isolated code in wrapper environment only; no claim instrumentation proves original ordinary source trace universally. Allocation errors/unmodeled exceptional/control effects remain out of scope.

Five independent certificate negative controls: drop scalar effect (preserving source anchor), forged dependency hash, missing native row, fabricated durable region, and swap append-before-pedalDown with unchanged final-value formula. Seven AST refused cases (including keys,finish). Source anchors/qualified scalar archive digests independently reverified, full finite native point order/coverage checked. New typed schema evidence and dependency hashes saved in source-results/result. This is a mechanically admitted fragment for native/BIL handoff; mathematical general formula valid under stated assumptions, not Lean formalization or arbitrary TS/full app proof.

## 4. Alias and opaque-effect controlled source cuts

Actual shallow snapshot test: after initial sustain(true,1), class finish returns a DISTINCT outer array, and old item is same object as stored item. After actual sustain(false,2) appends, earlier snapshot array still length1, later snapshot length2, old reference identical across all, old record [1,true] unchanged. A separately retained reference to actual owner array sees length2. Thus preserving existing element values as frame differs from deep record independence, shallow snapshot isolation, and outer alias non-observability. Native test independently verifies object/reference facts.

Out-of-admission actual class control explicitly replaces push on instance with a function recording a synthetic marker without array append. Actual sustain still changes pd and last, calls override to yield synthetic opaque record [1,true], and pedal length remains0. This is NOT an ordinary source execution admitted by main relation, NOT product behavior, and NOT evidence source always emits external effects. It proves why method spelling/readonly declaration is insufficient to grant aggregate append semantics or frame, and why unsupported dynamic effect needs conservative UNKNOWN or explicit summary rather than pretending appends always happen. No production modification or exploit scenario; purely private synthetic owner fixture.

Suggested probe/cert interface accepts the admitted scope input/owner/effect metadata, normalized result/ordered journal and source+scalar-IR anchors. On external alias/caller lifetime/exception/Map mutation or override cases, require independently established effect/ownership model or stop as UNKNOWN. Transfer to native-lifecycle and existing generic relation tools remains next integration step; this experiment does not claim retroactive integration. Other layers can use newly admitted action relation for typed query and proof compositions, or these target witnesses for testing observer domains. User's desired high-level mathematical verification gains precise local-state/refinement obligations instead of spontaneous code-specific wrapper equivalence assumptions. Do not confuse this with engineering assurance or source-wide app validation.

## 5. Replay

    python3 -B run_extract.py > source-results.json
    python3 -B check.py > results.json

SBS_LAB may point at exact same pinned prior archive and source. New extraction retains prior AST/lexical source-only qualified function definitions; neither app nor unrelated source module imported. Archive and source pins rechecked. Independent repeated outputs compared byte-for-byte. All generated scratch removed. No app runtime-wide guarantee, generic alias analyzer, arbitrary language/effect support, performance claim or source-project publication.
