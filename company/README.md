# Company — AI ที่ลงมือทำโปรเจกต์ (Workflow orchestration)

"บริษัท AI" ที่แบ่งงานข้ามโมเดลให้ประหยัด token แล้วลงมือสร้างโปรเจกต์จริง:

```
Opus (หัวหน้า)   อ่าน TASKS.md → เลือกงานที่ทำได้ ≤3 งาน (อิสระต่อกัน) + กำหนด tier
   │
Haiku / Sonnet   ทำแต่ละงานใน git worktree แยก (ไม่ชนกัน) → test → push branch → เปิด PR
   │
Sonnet (QA)      ตรวจแต่ละงานกับ "Done when"
   │
Opus             สรุปว่าอะไรพร้อมรีวิว / ต้องแก้ / งานถัดไป
```

งานถูก→Haiku, งานตรรกะ/UI→Sonnet, วางแผน/สรุป→Opus → ถูกกว่าให้ Opus ทำทุกอย่าง

## ⚠️ ก่อนรัน

- **ไม่รันเอง** — ต้องสั่งทุกครั้ง (ใช้หลาย agent, คิดเงิน)
- รัน **จากในโฟลเดอร์ repo kiw-mai-son ที่ clone แล้ว** (ไม่ใช่โฟลเดอร์ idea-lab) เพราะ agent ต้องเห็น `CLAUDE.md` + `TASKS.md` + โค้ดจริง และต้องมีสิทธิ์ push + เปิด PR (ล็อกอิน `gh` ไว้แล้ว)
- **การ merge:** ค่าเริ่มต้น `autoMerge: true` — MD (Opus) จะ merge **เฉพาะ PR ที่ QA ตัดสิน "พร้อมรีวิว" + ไม่มี blocker + CI เขียว** (squash + ลบ branch); อย่างอื่นปล่อย PR ไว้ให้คนดู. ตั้ง `autoMerge:false` เพื่อให้คน merge เองทุกตัว (โหมดเดิมตาม ROUTINE-SETUP.md). หมายเหตุ: build/QA agent ยัง "ห้าม merge" ตาม CLAUDE.md — การ merge เป็นขั้น MD แยกต่างหากที่สคริปต์สั่ง หลัง CI เขียว

## วิธีสั่งรัน

ใน Claude Code ที่เปิดอยู่ในโฟลเดอร์ repo kiw-mai-son:

> รัน workflow จากไฟล์ `/Users/aekleerome/Desktop/bot-business/idea-lab/company/kiw-mai-son-build.workflow.js`

Claude จะเรียก Workflow tool แบบ:

```
Workflow({ scriptPath: "/Users/aekleerome/Desktop/bot-business/idea-lab/company/kiw-mai-son-build.workflow.js" })
```

(หรือคัดลอกไฟล์นี้ไปไว้ใน repo kiw-mai-son ก็ได้ แล้วอ้าง path นั้นแทน)

จะเห็นความคืบหน้าสดด้วยคำสั่ง `/workflows` · เมื่อจบจะได้สรุป + ลิงก์ PR

## ทีมการตลาด & คอนเทนต์ (`content-plan.workflow.js`)

workflow แยกสำหรับทำ **ปฏิทินคอนเทนต์** ของคิวไม่ซ้อน แบบประหยัด token + เครื่องมือฟรีล้วน:

```
Sonnet (Strategist) วางมุม + 3 เสาหลักคอนเทนต์เดือนนี้
Haiku  (Content)    เขียน hook/สคริปต์/แคปชัน/แฮชแท็ก ต่อคลิป (ทำขนาน)
Sonnet (Planner)    รวมเป็นปฏิทินโพสต์ 2 สัปดาห์ + ระบุงานคน + สถานะบัญชี
```

สั่งรัน: `Workflow({scriptPath: ".../company/content-plan.workflow.js", args:{count:6}})` (รันที่ไหนก็ได้ ไม่ต้องใช้ repo) · ผลเป็น JSON (เซฟเองหลังรัน)

**เครื่องมือ (ฟรีทั้งหมด):** Claude (สคริปต์) · CapCut รุ่นฟรี (ตัดต่อ/ซับ) · TikTok Studio / Meta Business Suite / Metricool รุ่นฟรี (ตั้งเวลาโพสต์)

**🔌 สถานะบัญชี:** บอต **ไม่ได้เชื่อมบัญชีใดเลย** — คุณล็อกอิน & กดโพสต์เอง · ❌ ไม่โพสต์อัตโนมัติในกลุ่ม Facebook (ผิดกฎกลุ่ม) · หน้าคนจริง + คลิปจอจริง = คุณถ่ายเอง (ตรงกับแผนรายงาน §12.2)

## ปรับแต่ง

- `MAX_TASKS` (ค่าเริ่ม 3) — จำนวนงานต่อรอบ. เพิ่มแล้ว agent เยอะขึ้น/แพงขึ้น (คุม < 10 agent รวม)
- การเลือก tier อยู่ในคำสั่ง Phase "วางแผน" — ปรับเกณฑ์ haiku/sonnet ได้ที่นั่น
- โมเดลต่อ phase: ฟิลด์ `model` ใน `meta.phases` + `MODEL[...]` ในสคริปต์

## ข้อจำกัด / ความปลอดภัย

- agent ทำงานตาม `CLAUDE.md` ของ repo: ห้าม push main, ห้าม merge, ห้าม commit secret, ห้ามเพิ่มบริการเสียเงิน, งาน `[HUMAN]` ไม่แตะ
- งานที่ต้องบัญชี/secret/ตัดสินใจ → agent ใส่ `BLOCKED:` + เปิด draft PR แล้วหยุด
- รันซ้ำได้: ถ้าหยุดกลางคัน ใช้ `resumeFromRunId` (ดูผลเดิมที่ทำไปแล้วกลับมาทันที) — ดู tool result ตอนรัน
