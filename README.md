# idea-lab

เครื่องมือ **คิดไอเดีย + ทดสอบ แบบ 0 token** (รันในเบราว์เซอร์ล้วน) แยกจากโปรเจกต์หลัก เพื่อให้โปรเจกต์อื่น (เช่น คิวไม่ซ้อน) เรียกมาทดสอบไอเดียได้

## สองเครื่องมือ

| | ทำอะไร | สถานะ |
|---|---|---|
| **Market Simulator** (`market/`) | สุ่ม 1,000 personas ตามกลุ่มเป้าหมาย (scenario) → ให้คะแนนการตัดสินใจ `BUY / REFER / LATER / REJECT` ต่อข้อเสนอ → เทียบข้อเสนอหลายแบบ · รันซ้ำได้ด้วย seed · ส่งออก CSV/JSON · ก๊อป prompt สัมภาษณ์ 5 คนไปถาม AI ต่อ | ✅ ใช้ได้ |
| **Company Studio** (`studio/`, `company/`) | ทีม AI แบ่งงานข้ามโมเดล (Opus/Sonnet/Haiku) ลงมือทำโปรเจกต์จริงแบบประหยัด token ผ่าน Workflow orchestration | 🚧 กำลังตั้งค่า |

## รันในเครื่อง

ต้องเสิร์ฟผ่าน http (ES modules + `fetch` scenario ใช้ `file://` ไม่ได้):

```bash
cd idea-lab
python3 -m http.server 8080
# เปิด http://localhost:8080
```

ทดสอบ engine (ไม่ต้องใช้เบราว์เซอร์):

```bash
node --test
```

## โครงสร้าง

```
index.html            หน้า launcher
market/index.html     Market Simulator (UI)
studio/index.html     Company Studio (คำอธิบาย)
src/
  rng.js              seeded PRNG (mulberry32) — รันซ้ำได้ผลเดิม
  persona-engine.js   สร้างประชากรจาก scenario.audience
  scoring.js          ให้คะแนนการตัดสินใจซื้อ
  scenarios.js        ตัวโหลด scenario
  store.js            ประวัติรัน (localStorage) + export CSV/JSON
scenarios/
  salon-owners.json   กลุ่มร้านเสริมสวย (คิวไม่ซ้อน) + ข้อเสนอ v3/v4/pro
  generic-consumer.json
test/engine.test.mjs  เทสต์ความ reproducible ของ engine
```

## เพิ่ม scenario ใหม่

1. สร้างไฟล์ใน `scenarios/` (ดู `salon-owners.json` เป็นแม่แบบ): `audience` (ช่วงอายุ, งบ, segment, interests, pains) + `offers[]` (ราคา, billing, categoryTags, solvesPains, novelty/trust/switchCost/urgency 0–1)
2. เพิ่มชื่อไฟล์ใน `SCENARIO_FILES` ที่ `src/scenarios.js`

## หมายเหตุสำคัญ

ตัวเลขจาก simulator เป็น **ฮิวริสติกไว้เทียบข้อเสนอ** (ข้อไหนดีกว่าข้อไหน) ไม่ใช่การพยากรณ์ยอดจริง — ยังต้องยืนยันด้วยลูกค้า/ร้านจริงเสมอ. seed เดียวกัน + ค่าเดียวกัน = ผลเท่าเดิมทุกครั้ง (ไว้เทียบเวอร์ชันข้อเสนอให้เป็นธรรม)
