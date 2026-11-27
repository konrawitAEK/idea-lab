// =============================================================================
// Company — ทีมการตลาด & คอนเทนต์ (content plan workflow)
//
// สร้าง "ปฏิทินคอนเทนต์" ให้คิวไม่ซ้อนแบบประหยัด token + เครื่องมือฟรีล้วน:
//   Sonnet (Strategist) วางมุม/เสาหลักคอนเทนต์เดือนนี้
//   Haiku  (Content)    เขียนหัวข้อ/hook/สคริปต์/แคปชัน/แฮชแท็ก ต่อคลิป (ทำขนาน)
//   Sonnet (Planner)    จัดเป็นปฏิทินโพสต์ + ระบุขั้นที่คนต้องทำเอง + สถานะบัญชี
//
// เครื่องมือ (ฟรีทั้งหมด): Claude (สคริปต์) · CapCut รุ่นฟรี (ตัดต่อ) ·
//   TikTok Studio / Meta Business Suite / Metricool รุ่นฟรี (ตั้งเวลาโพสต์)
// ❌ ไม่โพสต์อัตโนมัติในกลุ่ม Facebook · 🙂 หน้าคนจริง + คลิปจอจริง = ถ่ายเอง
// 🔌 บอตไม่เชื่อมบัญชีใด — คนล็อกอิน & กดโพสต์เอง
//
// args: { count? = 6 }  (จำนวนคอนเทนต์)
// ผลลัพธ์เป็น JSON (workflow เขียนไฟล์ไม่ได้ — เซฟเองหลังรัน)
// =============================================================================

export const meta = {
  name: "content-plan",
  description: "ทีมการตลาด AI วางปฏิทินคอนเทนต์คิวไม่ซ้อน (เครื่องมือฟรี, ระบุงานคน + สถานะบัญชี)",
  whenToUse: "อยากได้หัวข้อ/สคริปต์/แคปชัน/แฮชแท็ก + ปฏิทินโพสต์ สำหรับคิวไม่ซ้อน",
  phases: [
    { title: "กลยุทธ์", detail: "Sonnet วางมุม + เสาหลักคอนเทนต์", model: "sonnet" },
    { title: "คอนเทนต์", detail: "Haiku เขียนทีละคลิป (ขนาน)", model: "haiku" },
    { title: "จัดตาราง", detail: "Sonnet รวมเป็นปฏิทินโพสต์", model: "sonnet" },
  ],
};

const COUNT = Math.max(3, Math.min(12, args?.count ?? 6));

// บริบทสินค้า (ฝังไว้ ไม่ต้องอ่าน repo)
const PRODUCT = `คิวไม่ซ้อน: ระบบจองคิวผ่าน LINE OA ของร้านทำผม/เล็บ/ต่อขนตา/บาร์เบอร์เล็ก
แก้: คิวซ้อน, ลูกค้าเบี้ยวนัด, ตอบแชทจองทั้งวัน · จุดขาย: ติดตั้งให้, ลูกค้ากดจองเองใน LINE ร้าน,
มัดจำพร้อมเพย์, เจ้าของลงคิวแทนได้ · ราคา 199/เดือน ฟรี 30 วัน · กลุ่มเป้าหมายอยู่ในกลุ่ม FB ช่าง`;

const TOOLS_NOTE = `เครื่องมือฟรีเท่านั้น: Claude(สคริปต์), CapCut รุ่นฟรี(ตัดต่อ/ซับ), TikTok Studio / Meta Business Suite / Metricool รุ่นฟรี(ตั้งเวลา).
ห้ามเสนอเครื่องมือเสียเงิน. ❌ ห้ามโพสต์อัตโนมัติในกลุ่ม FB. หน้าคนจริง/คลิปจอจริง = คนถ่ายเอง. บอตไม่เชื่อมบัญชีใด คนล็อกอิน+โพสต์เอง.`;

const STRAT_SCHEMA = {
  type: "object",
  properties: {
    angle: { type: "string", description: "มุมหลักของเดือนนี้" },
    pillars: { type: "array", items: { type: "string" }, description: "3 เสาหลักคอนเทนต์" },
    platforms: { type: "array", items: { type: "string" }, description: "แพลตฟอร์มเป้าหมาย (ฟรี)" },
  },
  required: ["angle", "pillars", "platforms"],
};

const PIECE_SCHEMA = {
  type: "object",
  properties: {
    hook: { type: "string", description: "ประโยคเปิด 3 วินาทีแรก" },
    format: { type: "string", description: "เช่น คลิปสั้น 15-30 วิ, รีล, โพสต์ภาพ" },
    platform: { type: "string" },
    script: { type: "string", description: "สคริปต์สั้นพูดได้จริง" },
    caption: { type: "string" },
    hashtags: { type: "array", items: { type: "string" } },
    editTool: { type: "string", description: "เครื่องมือตัดต่อฟรี (ปกติ CapCut รุ่นฟรี)" },
    humanMust: { type: "string", description: "สิ่งที่คนต้องทำเอง เช่น ถ่ายหน้าตัวเอง/จอจริง (ว่าง=ไม่มี)" },
  },
  required: ["hook", "format", "platform", "script", "caption", "hashtags", "editTool", "humanMust"],
};

// ---- Phase 1: กลยุทธ์ ----
phase("กลยุทธ์");
const strat = await agent(
  `คุณเป็นหัวหน้าการตลาดของ "คิวไม่ซ้อน".
${PRODUCT}
${TOOLS_NOTE}
วางมุมหลักของเดือนนี้ + 3 เสาหลักคอนเทนต์ + แพลตฟอร์มฟรีที่ควรเน้น. ส่งตาม schema.`,
  { phase: "กลยุทธ์", model: "sonnet", schema: STRAT_SCHEMA },
);
if (!strat) return { error: "วางกลยุทธ์ไม่สำเร็จ" };
log(`มุมเดือนนี้: ${strat.angle} · เสาหลัก: ${strat.pillars.join(", ")}`);

// ---- Phase 2: คอนเทนต์ (Haiku ขนาน) ----
phase("คอนเทนต์");
const pieces = (
  await parallel(
    Array.from({ length: COUNT }, (_, i) => () =>
      agent(
        `คุณเป็นครีเอเตอร์คอนเทนต์ของ "คิวไม่ซ้อน".
${PRODUCT}
มุมเดือนนี้: ${strat.angle}. เสาหลัก: ${strat.pillars.join(" / ")}.
เขียนคอนเทนต์ชิ้นที่ ${i + 1} (ให้ต่างจากชิ้นอื่น ใช้เสาหลัก ${strat.pillars[i % strat.pillars.length]}).
${TOOLS_NOTE}
ถ้าชิ้นนี้ต้องถ่ายหน้าคนจริง/จอจริง ให้ระบุใน humanMust. ส่งตาม schema.`,
        { phase: "คอนเทนต์", label: `content:${i + 1}`, model: "haiku", schema: PIECE_SCHEMA },
      ),
    ),
  )
).filter(Boolean);
log(`เขียนคอนเทนต์ ${pieces.length}/${COUNT} ชิ้น`);

// ---- Phase 3: จัดตาราง ----
phase("จัดตาราง");
const calendar = await agent(
  `คุณเป็นหัวหน้าการตลาด "คิวไม่ซ้อน". นี่คือคอนเทนต์ที่ทีมเขียน (JSON):
${JSON.stringify(pieces, null, 2)}

จัดเป็น "ปฏิทินโพสต์ 2 สัปดาห์" (เสาร์ถ่ายรวดเดียว ปล่อยสัปดาห์ละ 3): บอกวัน/แพลตฟอร์มต่อชิ้น.
สรุปท้ายด้วย:
1) รายการที่ "AI ทำให้เสร็จได้เลย" vs "คนต้องถ่าย/ลงมือเอง"
2) เครื่องมือฟรีที่ใช้แต่ละขั้น (ตัดต่อ=CapCut รุ่นฟรี, ตั้งเวลา=TikTok Studio/Meta Business Suite/Metricool รุ่นฟรี)
3) 🔌 สถานะบัญชี: บอตไม่ได้เชื่อมบัญชีใด — คุณล็อกอิน & กดโพสต์เอง; ไม่โพสต์อัตโนมัติในกลุ่ม FB
ตอบเป็นข้อความภาษาไทยอ่านง่าย (ไม่ต้อง schema).`,
  { phase: "จัดตาราง", model: "sonnet" },
);

log("เสร็จ — ได้ปฏิทินคอนเทนต์");
return {
  angle: strat.angle,
  pillars: strat.pillars,
  platforms: strat.platforms,
  pieces,
  calendar,
  tools: { write: "Claude (ฟรีในแผน)", edit: "CapCut รุ่นฟรี", schedule: "TikTok Studio / Meta Business Suite / Metricool รุ่นฟรี" },
  accounts: "บอตไม่เชื่อมบัญชีใด — คนล็อกอิน & โพสต์เอง · ไม่โพสต์อัตโนมัติในกลุ่ม FB",
};
