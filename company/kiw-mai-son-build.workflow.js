// =============================================================================
// Company — kiw-mai-son build workflow (Workflow orchestration, "option 2")
//
// A cost-routed "AI company" that actually BUILDS the project:
//   Opus (หัวหน้า) วางแผน → เลือกงานที่ทำได้จาก TASKS.md
//   Haiku/Sonnet (ลูกน้อง) ลงมือทำหลายงานพร้อมกัน แต่ละงานแยก branch + เปิด PR
//   Sonnet (QA) ตรวจว่าตรง "Done when" ไหม
//   Opus สรุปว่าอะไรพร้อมให้คุณรีวิว
//
// งานถูก = ใช้โมเดลถูก (Haiku) · งานยาก = Sonnet · วางแผน/ตรวจรวม = Opus
// → ประหยัด token เทียบกับให้ Opus ทำทุกอย่าง
//
// วิธีรัน: ดู company/README.md  (ต้องรันจากในโฟลเดอร์ repo kiw-mai-son ที่ clone แล้ว)
// ไม่รันอัตโนมัติ — ต้องสั่งเอง (billed, ใช้หลาย agent)
// =============================================================================

export const meta = {
  name: "kiw-mai-son-build",
  description: "AI company builds kiw-mai-son: plan from TASKS.md, fan out to cheap models, verify, open PRs",
  whenToUse: "สร้างฟีเจอร์ของคิวไม่ซ้อนต่อจาก TASKS.md แบบแบ่งงานข้ามโมเดลให้ประหยัด token",
  phases: [
    { title: "วางแผน", detail: "Opus อ่าน TASKS.md เลือกงานที่ทำได้", model: "opus" },
    { title: "ลงมือ", detail: "Haiku/Sonnet ทำแต่ละงานใน worktree แยก + เปิด PR" },
    { title: "ตรวจงาน", detail: "Sonnet ตรวจกับ Done-when" },
    { title: "สรุป", detail: "Opus สรุปสถานะให้รีวิว", model: "opus" },
  ],
};

// งานกี่ชิ้นต่อรอบ (คุมให้ < 10 agent: 1 plan + N build + N verify + 1 summary)
const MAX_TASKS = 3;

// map tier -> โมเดลจริง
const MODEL = { haiku: "haiku", sonnet: "sonnet", opus: "opus" };

const PLAN_SCHEMA = {
  type: "object",
  properties: {
    tasks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string", description: "รหัสงาน เช่น T2" },
          title: { type: "string" },
          tier: { type: "string", enum: ["haiku", "sonnet"], description: "haiku=งานย่อย/กลไกชัด, sonnet=งานตรรกะ/UI/ออกแบบ" },
          why: { type: "string", description: "ทำไมเลือกงานนี้ และทำไม tier นี้" },
        },
        required: ["id", "title", "tier", "why"],
      },
    },
    note: { type: "string", description: "ถ้าไม่มีงานทำได้เลย อธิบายว่าทำไม (รอ HUMAN/needs)" },
  },
  required: ["tasks", "note"],
};

const BUILD_SCHEMA = {
  type: "object",
  properties: {
    id: { type: "string" },
    branch: { type: "string" },
    prUrl: { type: "string", description: "ลิงก์ PR ที่เปิด หรือว่างถ้าเปิดไม่ได้" },
    testsPass: { type: "boolean" },
    testCommand: { type: "string" },
    summary: { type: "string", description: "ทำอะไรไปบ้าง" },
    blocked: { type: "string", description: "ถ้าติด อธิบายสิ่งที่ต้องการ (ไม่ติด = ว่าง)" },
  },
  required: ["id", "branch", "testsPass", "summary", "blocked"],
};

const VERIFY_SCHEMA = {
  type: "object",
  properties: {
    id: { type: "string" },
    meetsDoneWhen: { type: "boolean" },
    issues: { type: "array", items: { type: "string" } },
    verdict: { type: "string", enum: ["พร้อมรีวิว", "ต้องแก้", "บล็อก"] },
  },
  required: ["id", "meetsDoneWhen", "issues", "verdict"],
};

// ---- Phase 1: วางแผน (Opus lead) --------------------------------------------
phase("วางแผน");
const plan = await agent(
  `คุณเป็นหัวหน้าทีม (Tech Lead) ของโปรเจกต์ kiw-mai-son.
อ่าน CLAUDE.md และ TASKS.md ในโฟลเดอร์นี้ให้ครบ.
เลือกงานที่ "ทำได้ตอนนี้" ไม่เกิน ${MAX_TASKS} งาน: ต้องไม่ใช่ [HUMAN], ไม่มีบรรทัด BLOCKED:, และทุก needs: ถูกติ๊กแล้วบน main, และยังไม่มี PR เปิดค้างสำหรับงานนั้น.
เลือกเฉพาะงานที่ "เป็นอิสระต่อกัน" (แก้คนละไฟล์/โมดูล) เพื่อทำพร้อมกันได้ไม่ชนกัน.
กำหนด tier ต่อแต่ละงาน: haiku สำหรับงานกลไกชัดเจน/เล็ก, sonnet สำหรับงานที่ต้องออกแบบ/ตรรกะ/UI.
ถ้าไม่มีงานทำได้เลย ส่ง tasks ว่างและอธิบายใน note.
ส่งเฉพาะข้อมูลตาม schema เท่านั้น.`,
  { phase: "วางแผน", model: MODEL.opus, schema: PLAN_SCHEMA },
);

if (!plan || plan.tasks.length === 0) {
  log(`ไม่มีงานที่ทำได้: ${plan?.note ?? "วางแผนไม่สำเร็จ"}`);
  return { planned: 0, note: plan?.note ?? "no plan", results: [] };
}

const tasks = plan.tasks.slice(0, MAX_TASKS);
log(`เลือก ${tasks.length} งาน: ${tasks.map((t) => `${t.id}[${t.tier}]`).join(", ")}`);

// ---- Phase 2+3: ลงมือ (worktree แยก) แล้วตรวจ — pipeline ไม่มี barrier --------
const results = await pipeline(
  tasks,
  // stage 1: build — แต่ละงานใน worktree ของตัวเอง (กันแก้ไฟล์ชนกัน), โมเดลตาม tier
  (task) =>
    agent(
      `คุณเป็น developer ในทีม kiw-mai-son. ทำ "งาน ${task.id}: ${task.title}" จาก TASKS.md ให้เสร็จ ตามกติกาใน CLAUDE.md.
ขั้นตอน:
1. สร้าง branch ai/${task.id.toLowerCase()}-<ชื่อสั้น> จาก main.
2. เขียนโค้ดเฉพาะงานนี้. รัน lint + test จนทุกข้อใต้ "Done when" ผ่าน. วางคำสั่งและผลในสรุป.
3. ติ๊กงานใน TASKS.md บน branch + เพิ่ม 1 บรรทัดใต้ Log.
4. commit (ห้าม commit secret), push branch, เปิด PR ไปยัง main หัวข้อ "${task.id}: ${task.title}" พร้อมเช็กลิสต์ว่าคนต้องตรวจอะไรบนมือถือจริง.
ห้าม push main, ห้าม merge, ห้ามเพิ่มบริการเสียเงิน.
ถ้าติด (ต้อง secret/บัญชี/สเปกไม่ชัด) ใส่บรรทัด BLOCKED: ใต้งาน เปิด draft PR เท่าที่ทำได้ แล้วหยุด — รายงานใน blocked.
ส่งข้อมูลตาม schema.`,
      { phase: "ลงมือ", label: `build:${task.id}`, model: MODEL[task.tier], isolation: "worktree", schema: BUILD_SCHEMA },
    ),
  // stage 2: verify — Sonnet QA ตรวจกับ Done-when (อ่าน diff/PR ของงานนั้น)
  (build, task) =>
    build == null
      ? null
      : agent(
          `คุณเป็น QA ของ kiw-mai-son. ตรวจงาน ${task.id}: ${task.title}.
ดู branch ${build.branch} และ PR (${build.prUrl || "ยังไม่มีลิงก์"}) เทียบกับหัวข้อ "Done when" ของงานนี้ใน TASKS.md.
รัน test ซ้ำถ้าจำเป็น. ตัดสินตรงไปตรงมา: ตรงครบไหม, มีอะไรต้องแก้, สรุป verdict.
ส่งข้อมูลตาม schema.`,
          { phase: "ตรวจงาน", label: `verify:${task.id}`, model: MODEL.sonnet, schema: VERIFY_SCHEMA },
        ),
);

// pipeline() คืนผลของ stage สุดท้าย (verify) ต่อ item; verify พก id กลับมาด้วย
const verify = results.filter(Boolean);

// ---- Phase 4: สรุป (Opus) ----------------------------------------------------
phase("สรุป");
const summary = await agent(
  `คุณเป็นหัวหน้าทีม kiw-mai-son. นี่คือผลการตรวจงานรอบนี้ (JSON):
${JSON.stringify(verify, null, 2)}

เขียนสรุปสั้น ภาษาไทย ให้เจ้าของโปรเจกต์รีวิวตอนกลางคืน:
- งานไหน "พร้อมรีวิว" (ลิงก์ PR ถ้ามี) และต้องเช็กอะไรบนมือถือจริง
- งานไหน "ต้องแก้/บล็อก" และเพราะอะไร
- งานถัดไปที่ควรทำรอบหน้า
ตอบเป็นข้อความอย่างเดียว (ไม่ต้อง schema).`,
  { phase: "สรุป", model: MODEL.opus },
);

log("เสร็จรอบนี้ — ดูสรุปด้านล่าง");
return {
  planned: tasks.length,
  tasks: tasks.map((t) => ({ id: t.id, tier: t.tier })),
  verify,
  summary,
};
