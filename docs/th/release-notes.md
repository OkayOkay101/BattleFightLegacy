# บันทึกรุ่นและการตรวจรับ

[English](../en/release-notes.md) · [สารบัญ](index.md)

## 2026-12-12 — เผยแพร่ Sound Edition (GitHub edition)

- **Release:** [`standalone-2026-12-12-sound`](https://github.com/OkayOkay101/BattleFightLegacy/releases/tag/standalone-2026-12-12-sound) build จาก `28a8659` ด้วย `npm run desktop:build:github:sound` มีเสียงเอฟเฟกต์ เพลง ตัวปรับระดับเสียง และเมนู Credits ไม่มี Reimu & Marisa
- **ไฟล์:** `BattleFight-Portable-1.0.0-no-touhou-sound.exe` ขนาด 154,242,631 bytes SHA256 `055261aeafaae23bb374d2eae6052d0f7b63cab909d59381128c0b277fc2f02a` Windows x64 ยังไม่เซ็นดิจิทัล
- **ปัญหาที่ทราบ:** EXE นี้ขาดไฟล์เสียง 9 ไฟล์ เสียงเหล่านี้จึงไม่ดัง: ปืนลูกซอง ปืนกระสุนหมด มินิกัน ปืนพก ไรเฟิล รีโหลด ไอ และเสียงกรีดร้องสองแบบ (`game.json` อ้างถึง `man_cough` และ `man_scream1` หลายจุด) สาเหตุคือไฟล์เสียงไม่ได้เก็บใน Git และเครื่องที่ build ไม่มี `assets/modd.s3.amazonaws.com/sprites/`
- **ก่อน build แบบมีเสียง:** คัดลอกไฟล์เสียงลง `assets/` ก่อน แล้วตรวจว่าผล build แสดง `missingAudioCount: 0`
- **ลบ workflow:** ลบ `release-desktop-sound.yml` แล้ว เพราะเครื่องของ GitHub ไม่มีไฟล์เสียง จึงจะเผยแพร่ EXE ที่ไม่มีเสียง

## 2026-11-25 — ปรับปรุง UI เป็น Minimal Dark Glass

- **ระบบธีมกลาง (`assets/css/legacy-glass.css`):** เพิ่ม stylesheet กลางสไตล์ Minimal Dark Glass (`rgba(8, 15, 29, 0.72)` พร้อม `backdrop-filter: blur(14px)` และสีเน้น Cyan `#38bdf8`) ครอบคลุมหน้าเมนู, HUD, modals, และ Custom Units / Solo Test โดยคง DOM ID เดิมไว้ครบ
- **Top-Left Tools Hub (`src/index.ejs`, `src/templates/dev-console.ejs`):** รวมตัวเลือกภาษาและปุ่ม Dev Console ไว้ใน `#bf-tools-hub` / `#bf-tools-drawer` มุมบนซ้าย (เปิด-ปิดได้ด้วยปุ่มลัด `F9`)
- **Menu, Lobby & Spectator (`src/templates/menu.ejs`):** ปรับ `#training-demo-settings`, `.train-dashboard`, `.demo-options`, `#training-demo-spectator`, และ `#training-demo-stats` เป็นการ์ด Dark Glass
- **In-Game HUD, Chat & Kill Feed (`src/templates/gui.ejs`, `src/templates/chat.ejs`, `KillFeedUiComponent.js`, `UnitUiComponent.js`):**
  - Chat จางอัตโนมัติหลังไม่มีข้อความ 6 วินาที (`.bf-chat-faded`) และกลับมาสว่างเมื่อมีข้อความใหม่, hover หรือกด `Enter`
  - Kill feed จำกัดสูงสุด 4 แถวแบบกระชับและจางหายหลัง 4.5 วินาที
  - ปรับข้อความบน `#attribute-bars` เป็นสีขาว `#f8fafc` เพื่อความคมชัด
- **Pixi In-World HUD (`PixiAttributeBar.js`, `IgePixiFloatingText.js`, `MinimapComponent.js`):** ลดความหนาแถบเลือดบนหัวยูนิต (`7px` × `72px`), ปรับฟอนต์ตัวเลขดาเมจ (`14px` sans-serif ขอบ `#080f1d`), และย้าย Minimap ไปมุมบนขวา (`y = 44`) ไม่ทับ Chat มุมล่างซ้าย

**การตรวจรับ:** ทดสอบ HTTP `200 OK` ที่ `/` และ `/assets/css/legacy-glass.css`, ผ่าน `node --check` ทั้ง 5 ไฟล์ JS ที่แก้ไข, `npm run test:desktop` ผ่าน 21/21, `npm run test:desktop:runtime` ผ่าน 1/1, และจับภาพหน้าจอจริงผ่าน headless Chrome (`1440×900`) ครบ 4 หน้าจอ (Menu, Tools Drawer, Custom Units, Character Select / HUD) โดยไม่พบ runtime error

**Build EXE ใหม่แล้ว (รุ่น GitHub):** `dist/portable/BattleFight-Portable-1.0.0-no-touhou.exe` ขนาด 128,792,636 bytes SHA256 `3b1d5b1b83c644b24d71531a34ab47625eaca59c88a512ae2894eac86621df65` Windows x64 ยังไม่เซ็นดิจิทัล (`fallbackUnitCount: 0`, `missingSourceVisualCount: 0`) เผยแพร่ที่ release `standalone-2026-11-25`

## 2026-10-20 — Solo Test และ Morrow

Commit `39afe69` บน `codex/battlefight-bots`

- **Solo Test:** สนามแยกที่ไม่มีบอท เลือกได้ทุกตัวละครในเมนูทั้ง 45 ตัว ไม่ต้องมีคัสตอมยูนิตที่บันทึกไว้ มีหุ่นเป้านิ่ง การตาย/เกิดใหม่ ปุ่มเริ่มใหม่ และโปรเซสของตัวเองที่ปิดพร้อม session เมนูจะเปิดเป็น popup (เบราว์เซอร์) หรือผ่าน Electron IPC
- **Morrow:** ตัวละครใหม่ มี Compass Bolt, Banked, หมุดเส้นทางที่หมดอายุใน 7 วินาที และ Atlas (เตือน 800 ms, โดนเป้าละครั้ง, ถูกกำแพงตัด) ยังไม่รวมในการฝึก production และการโคลนเป็นคัสตอมยูนิต
- **แก้ระหว่างตรวจรับ:** ขยายขนาดชนและขนาดภาพของกระสุนกับหมุด, Atlas คงขนาดที่ stream มา, แก้ช่วงแรกของ Banked และการเลี้ยวที่หมุด, เก็บจุดชน raycast ที่ใกล้สุด, ลงทะเบียน timer ของ Morrow ให้ sandbox ล้าง, หุ่นเป้าไม่เกิดทับกัน
- **Sixth Diva และ Emo & Sky:** ทั้ง 8 สกิลยิงออก มีภาพกระสุน และทำดาเมจได้ใน client เบราว์เซอร์จริง การเสียเลือดของ Sixth Diva เป็นต้นทุนที่ออกแบบไว้ (10 HP ต่อใบมีด/นัด; Hexa-Shift แลกเลือดกับความเร็วหรือฮีลชั่วคราว) สกิล 3 และ Brillant Catastrophe ของ Emo & Sky มีดีเลย์ในตัวสูงสุดราว 6.5 วินาที ไฟล์ export ต้นฉบับยังเป็นเวอร์ชันเก่า (สคริปต์ใช้ตำแหน่งไอเทม, URL ภาพภายนอก, ตัวสร้างกระสุนหายเมื่อชน) ส่วน source นี้แก้แล้ว
- **Repository:** คืนค่า `.gitignore` เดิมที่ถูกเขียนทับ และไม่รวมไฟล์ผลลัพธ์ในเครื่อง (backups, reports, dist, video, cache, JSON ผลลัพธ์)

**การตรวจ:** ชุดทดสอบ Solo/Morrow/กระสุนผ่าน 17/17 เมื่อ 2026-10-20 (รอบ QA 2026-10-12 ผ่าน 45/45 ดู [QA ของ Solo Test](../qa/2026-10-12-solo-test.md)) ยังไม่ได้รันชุดเต็มซ้ำ

**แก้ Atlas:** Atlas Unfolded แสดงเส้นเตือนแต่ไม่เคยทำดาเมจ เพราะเกมใช้ physics Planck ซึ่ง `rayCast` รับ `(point1, point2, callback)` แต่ Atlas ส่ง callback เป็นตัวแรก raycast จึงไม่เจอยูนิตและกำแพงไม่ตัดเส้น ตอนนี้ใช้ลำดับของ Planck แล้ว (engine อื่นยังใช้ลำดับ Box2D) และทำดาเมจ 30 ตามที่ตั้งไว้ มี regression test ครอบคลุมลำดับพารามิเตอร์ของ Planck

**Build EXE ใหม่แล้ว:** `dist/portable/BattleFight-Portable-1.0.0.exe` ขนาด 129,135,705 bytes SHA256 `8a95e53557f19bebb25e2cade757729a4a028297925b2febdf6b4d78c5b7a3eb` Windows x64 ยังไม่เซ็นดิจิทัล มี Solo Test, Morrow, การแก้ Atlas และโฟลเดอร์ `licenses/` ที่รวม notice ของ Taro ไลบรารีเบราว์เซอร์ npm และ THIRD-PARTY-NOTICES.md สคริปต์แพ็กเกจแก้ให้นำภาพ `/assets/morrow` จาก `src/assets/morrow` เหมือนเซิร์ฟเวอร์ source ผล build ไม่มีภาพหาย และไม่มียูนิตที่ใช้ภาพสำรอง ทดสอบ desktop ผ่าน 19/19 และ smoke test ของ Electron ผ่าน 1/1

**เปลี่ยนชื่อ (2026-10-21):** อาวุธ Morphling เป็น Morph, Malevolent Orchid เป็น Orchid และ Corkmaster เป็น Cork พร้อมสกิล Shot, Blow, Bait และ Block เปลี่ยนเฉพาะชื่อที่แสดง ไม่ได้เปลี่ยน key ของตัวแปรภายใน

**ทดลองเล่น EXE:** เล่นผ่านเบราว์เซอร์ที่ต่อกับเซิร์ฟเวอร์ใน EXE โดยส่ง input ผ่านเครือข่ายของเกม โหมด Play Game สู้กับ AI ได้ มี kill feed สด สกิลของ Sixth Diva ยิงออกและเห็นกระสุนครบ ใน Solo Test สกิลทั้ง 4 ของ Emo & Sky มีภาพและทำดาเมจหุ่นเป้า Morrow ทำดาเมจ 12 (Compass Bolt), 22 (Banked Delivery) และ 30 (Atlas) ไม่มี script error ส่วนหน้าต่าง Electron ตรวจด้วย smoke test ไม่ได้เล่นด้วยมือ

## 2026-10-09 — Custom Units และ Custom Weapons

- Custom Units รองรับต้นฉบับที่เลือกเล่นได้ครบ 44 ตัว มี ID แยก ร่าง ทรัพยากร และสนามผู้เล่น/heuristic
- Custom Weapons เพิ่ม CRUD ในเครื่องแบบมีเวอร์ชัน ตั้งยิงเดี่ยว/กระจาย/เป็นชุด เลือกทุกช่อง snapshot คงที่ และดาเมจจริงบนเซิร์ฟเวอร์
- แก้ event ชนกระสุนที่เรียกสคริปต์ดาเมจซ้ำ กระสุน custom ป้องกัน impact ซ้ำและเก็บเครดิต damage/kill หลังผู้ยิงตาย นัดที่รอยิงยกเลิกเมื่อเปลี่ยนช่วงชีวิต และกระสุนก่อนเฟรมแรกมี deadline ที่ถูกต้อง
- Equipment มีอาวุธประจำตัวกับ custom ที่บันทึก ไม่เสนอ Stardust Storm/Debris Strike เป็นตัวเลือกเสริมข้ามตัว PewPew คงอาวุธเดิมและชุดอุปกรณ์ที่บันทึกก่อนหน้ายังรองรับ ไม่เพิ่มอาวุธประจำตัวซ้ำเป็นตัวเลือกเฉพาะชุดเดิม
- Refresh คู่มืออังกฤษ/ไทย API/การบันทึก เครดิต AI ช่วยพัฒนา และหลักฐาน license ในเครื่อง รายการฝึก production, schema และเกณฑ์ Champion คงเดิม

### Portable ที่ build ไว้ (2026-10-09)

| รายการ | ข้อมูล build ที่ตรวจแล้ว |
|---|---|
| ไฟล์ | `dist/portable/BattleFight-Portable-1.0.0.exe` |
| แพลตฟอร์ม | Windows x64 ยังไม่เซ็นดิจิทัล |
| ขนาด | 127,822,333 bytes / 127.82 MB / 121.90 MiB |
| SHA256 | `790bd70ea0d5dbec366253f1b79a9515a27ea956feab471a15ab528a52a1f14d` |
| Seed ที่อนุมัติ | Champion `n-000027`, ก่อนหน้า `n-000024`; policy หมายเลข 53 ไฟล์ |
| Audit ทรัพยากร | desktop-data 1,294 ไฟล์ app.asar 5,347 รายการ ไม่มีเสียง/Python/trainer/optimizer และไม่มีภาพสูญหาย |

EXE นี้มี Custom Weapons กับการแก้กระสุนตอนเริ่ม/หลังผู้ยิงตาย แต่สร้างก่อนแก้ catalog อุปกรณ์ล่าสุดและ refresh เอกสาร งานเผยแพร่เอกสารไม่ได้สร้าง EXE หรือ GitHub Release ใหม่ ต้อง build อีกครั้งเพื่อรวม source ที่แก้ภายหลัง ข้อมูลที่บันทึกอยู่ใน user-data และไม่ถูกฝังเป็นตัวอย่างยูนิต/อาวุธในแพ็กเกจ

### หลักฐานและข้อจำกัดการตรวจ

ชุดรวม 508 กรณีของงาน implementation จบด้วยผ่าน 502 ล้มเหลว fixture Stardust สองกรณี และข้ามสี่กรณี opt-in ฝึก/optimizer/CLI สองกรณีนั้นเรียกยิงก่อน clock เอนจินเริ่ม Fixture ถูกแก้ให้รอ clock จริงแล้ว ชุดตรวจซ้ำผ่าน 17/17 รวม Box2D ชนจริง single/spread/burst/native ยังไม่ได้รันคำสั่งเต็ม 508 กรณีซ้ำหลังแก้ fixture

ชุดยาวทั้งสี่ผ่าน ได้แก่ runtime 44 ต้นแบบ ผลสกิลเดิม heuristic อัตโนมัติ และ matrix อาวุธ custom Matrix ตรวจ 173 ช่องร่างหลัก × สามรูปแบบ × สอง controller = 1,038 กรณี พร้อมตาย/เกิดใหม่ 264 กรณี ดาเมจยิงเดี่ยว/กระจายห้าเม็ด/ชุดสามนัดเป็น 10/50/30 การวัด matrix แยกสภาพและส่ง callback ชน ส่วนอีกสี่กรณีใช้การชนที่ Box2D สร้างจริง

Web/Electron จาก source ผ่าน 2/2 และ portable EXE จริงผ่าน 1/1 ครอบคลุม CRUD ภาษา/ร่างที่แก้ ชุดอาวุธที่บันทึก ภาพตัวละคร/กระสุน การเดินและปิดสนาม เป็นการเล่นที่เรนเดอร์จริงด้วยตัวอย่าง ไม่ใช่การเล่น browser แบบ manual 44 รอบ Archive ของ portable ผ่าน 7-Zip ดูรายละเอียดหลักฐานย้อนหลังใน [บันทึก implementation](../superpowers/plans/2026-10-09-custom-weapons-progress.md)

แทนช่องสกิลเดิมอาจทำให้กลไกที่พึ่งสกิลนั้นใช้ไม่ได้ และ passive เดิมอาจยิงกระสุน native เพิ่มเอง Custom ใช้เฉพาะสนามทดลองในเครื่อง ช่องว่าง notices และที่มาแอสเซ็ตที่ยังยืนยันไม่ได้อยู่ใน [License](licenses.md) การ build สำเร็จไม่ใช่การให้สิทธิ์ใหม่
