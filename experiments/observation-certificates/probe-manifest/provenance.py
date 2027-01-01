from pathlib import Path
import hashlib,os
LAB=Path(os.getenv('SBS_LAB','/Users/g4i/lab'))
ARC=Path(os.getenv('SBS_CERT_ROOT',str(LAB/'code-formalization/experiments/observation-certificates')))
PINS={
 'shadow/source-setter':('shadow/apps/desktop/src/edit_raw_foundation_controller.cpp','fb05e3b7070a910972e365438b552d17d23762c0ed9e4773c825bb7593c795b7'),
 'shadow/ui-slider':('shadow/apps/desktop/qml/PrecisionRawDenoiseAdjustments.qml','658a4476ee7ead8937408013db83152fc52a903b58736b2bd7cf585a97be519a'),
 'shadow/edited-hook':('shadow/apps/desktop/src/edit_foundation_controller.cpp','c5d5515d4fd2ea9de001b5bf5b30a7e019dede7c52dafe1c3b12b374e73eb50b'),
 'shadow/property':('shadow/apps/desktop/src/edit_controller.hpp','393c8ad0ebc75d9a756dd16b4ddc37ad3eb42e889a5ec4cc8b68965f5bc015aa'),
 'shadow/test-slider':('shadow/apps/desktop/tests/precision_raw_foundation_adjustments_contract_test.cpp','3d1a6449443c3be1571ce95f3706122b4c8b690454f3da664c43f5c4bb025140'),
 'shadow/test-smoke':('shadow/apps/desktop/src/ai_runtime_smoke/raw_foundation.cpp','ce9df267115250f9150759d30306c1f8960f516145541d4b98daea65ad0e6496'),
 'shadow/test-gate':('shadow/apps/desktop/tests/edit_preview_contract_test.cpp','d5d54f889ef3ef27a88aa71b9ac74eabfbfddf0180990e7ce958c863d8b9a954'),
 'shadow/test-rust':('shadow/crates/shadow-domain/src/recipe/raw_foundation_denoise/tests.rs','408fdd0b32bb90773698aa9c744970e5ab7cbfde05abe5d5084f0254e8ef977b'),
 'shadow/test-ffi':('shadow/crates/shadow-desktop-bridge/src/recipe_v1/ffi_adapter/tests.rs','dd3e63b30efe4ed0792ffe1553a37aa70cc8488025215076aaeef0d9cbc93955'),
 'wave/test-rust':('wave/crates/echo-domain/src/adjustment/tests.rs','131967f699e60c071eefac6c3272ded3d7b4a5be2204e4872d9fc433816381bf'),
 'wave/test-engine':('wave/cpp/echo-audio/tests/adjustment_engine_test.cpp','0f582509a9a0462e9c1ceebf6b185f07f39cecd3269889c68061014110c78f10'),
 'wave/caller':('wave/apps/desktop/src/desktop_backend.cpp','66cde16ada8f44550d5ae2dfdeba250fcd4203354df21ecf8a4c77cace6ec860'),
 'shadow/native-adapter':('@ffi-retraction/evidence.py','dc46da5251cc69834e29b3adad9b69862d6503c5b1555a2ed03c7c9593a17926'),
 'shadow/accepted-proof':('@ffi-retraction/results.json','c07a8a1f0f482ddfa812f82c4db5d1b78a61fc446cab6b25d456317283f670b5'),
 'wave/native-adapter':('@boundary-compose/native.py','55004b92e94053bef099ddd009cdb2b54d9586459b48a408816759c0938d0aa0'),
 'wave/accepted-proof':('@boundary-compose/results.json','f99c9afd4ed21cccd588a03978f7ce6450184ab3af5f97d9e481675286d58060')
}
def sha(b):return hashlib.sha256(b).hexdigest()
def require(p,m="invariant"):
 if not p:raise ValueError(m)
def checked(k):
 path,h=PINS[k]; p=(ARC/path[1:] if path.startswith('@') else LAB/path)
 b=p.read_bytes();require(sha(b)==h,'source or evidence drift: '+path)
 return b.decode()
def all_pins():return {k:checked(k) for k in PINS}
def block(s,start):
 require(s.count(start)==1,'not unique: '+start);i=s.index(start);j=s.index('{',i)+1;n=1;k=j
 while n and k<len(s):
  n+=(s[k]=='{')-(s[k]=='}');k+=1
 require(n==0,'missing brace');return s[i:k]
def span(s,part):
 require(s.count(part)==1,'ambiguous span');i=s.index(part)
 return {'lines':[s[:i].count('\n')+1,s[:i+len(part)].count('\n')+1],'sha256':sha(part.encode())}
