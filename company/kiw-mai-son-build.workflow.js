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
    { title: "ลงมือ", detail: "Haiku/Sonnet ทำแต่ละงานทีละงาน + เปิด PR" },
    { title: "ตรวจงาน", detail: "Sonnet ตรวจกับ Done-when" },
    { title: "ปิดงาน (MD)", detail: "Opus merge PR ที่ QA ผ่าน + CI เขียว", model: "opus" },
    { title: "สรุป", detail: "Opus สรุปสถานะให้รีวิว", model: "opus" },
  ],
};

// ---- args (ดู company/README.md) --------------------------------------------
// repoDir : path เต็มของ repo kiw-mai-son ที่ clone แล้ว (จำเป็น ถ้าไม่ได้รันจากในนั้น)
// onlyTask: ทำเฉพาะงานนี้ เช่น "T2" (ข้ามการวางแผน)
// tier    : tier ของ onlyTask (ค่าเริ่ม sonnet)
// maxTasks: จำนวนงานต่อรอบ ถ้าให้ Opus วางแผน (ค่าเริ่ม 2)
const REPO = args?.repoDir ?? ".";
const ONLY_TASK = args?.onlyTask ?? null;
const ONLY_TIER = args?.tier ?? "sonnet";
const MAX_TASKS = args?.maxTasks ?? 2;
// autoMerge: ให้ MD merge PR ที่ QA ผ่าน + CI เขียวเอง (ค่าเริ่ม true). false = ปล่อยให้คน merge
const AUTO_MERGE = args?.autoMerge ?? true;

// ทำงานทีละงานตามลำดับ (ไม่ใช้ worktree) — ปลอดภัยกับ repo เดียว/นेสted repo
// map tier -> โมเดลจริง
const MODEL = { haiku: "haiku", sonnet: "sonnet", opus: "opus" };

const CWD = `ทำงานในโฟลเดอร์ repo: ${REPO}\n(cd เข้าไปก่อนทุกครั้ง; อ่าน ${REPO}/CLAUDE.md และ ${REPO}/TASKS.md แล้วทำตามเคร่งครัด)`;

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

const MERGE_SCHEMA = {
  type: "object",
  properties: {
    id: { type: "string" },
    merged: { type: "boolean" },
    note: { type: "string", description: "ถ้าไม่ merge อธิบายเหตุผล (CI แดง/conflict/ฯลฯ)" },
  },
  required: ["id", "merged", "note"],
};

// ---- Phase 1: วางแผน (Opus lead) — ข้ามถ้าระบุ onlyTask ----------------------
let tasks;
if (ONLY_TASK) {
  tasks = [{ id: ONLY_TASK, title: ONLY_TASK, tier: ONLY_TIER, why: "ระบุด้วย onlyTask" }];
  log(`เจาะงานเดียว: ${ONLY_TASK}[${ONLY_TIER}]`);
} else {
  phase("วางแผน");
  const plan = await agent(
    `คุณเป็นหัวหน้าทีม (Tech Lead) ของโปรเจกต์ kiw-mai-son.
${CWD}
**สำคัญ:** ก่อนอ่าน ต้อง sync main ให้ล่าสุดก่อน: git checkout main && git fetch origin && git merge --ff-only origin/main (ถ้า ff ไม่ได้ ใช้ git reset --hard origin/main). แล้วค่อยอ่าน TASKS.md จาก main ที่ sync แล้ว — งานที่ติ๊ก [x] ถือว่าเสร็จ อย่าหยิบซ้ำ.
เลือกงานที่ "ทำได้ตอนนี้" ไม่เกิน ${MAX_TASKS} งาน: ต้องไม่ใช่ [HUMAN], ไม่มีบรรทัด BLOCKED:, และทุก needs: ถูกติ๊กแล้วบน main, และยังไม่มี PR เปิดค้างสำหรับงานนั้น.
เรียงตามลำดับใน TASKS.md. กำหนด tier: haiku สำหรับงานกลไกชัดเจน/เล็ก, sonnet สำหรับงานที่ต้องออกแบบ/ตรรกะ/UI.
ถ้าไม่มีงานทำได้เลย ส่ง tasks ว่างและอธิบายใน note. ส่งเฉพาะข้อมูลตาม schema.`,
    { phase: "วางแผน", model: MODEL.opus, schema: PLAN_SCHEMA },
  );
  if (!plan || plan.tasks.length === 0) {
    log(`ไม่มีงานที่ทำได้: ${plan?.note ?? "วางแผนไม่สำเร็จ"}`);
    return { planned: 0, note: plan?.note ?? "no plan", results: [] };
  }
  tasks = plan.tasks.slice(0, MAX_TASKS);
  log(`เลือก ${tasks.length} งาน: ${tasks.map((t) => `${t.id}[${t.tier}]`).join(", ")}`);
}

// ---- Phase 2+3: ลงมือทีละงาน (ไม่ worktree) แล้วตรวจ -------------------------
// ทำตามลำดับเพื่อกัน git สลับ branch ชนกันใน checkout เดียว
const verify = [];
for (const task of tasks) {
  phase("ลงมือ");
  const build = await agent(
    `คุณเป็น developer ในทีม kiw-mai-son. ทำ "งาน ${task.id}: ${task.title}" ให้เสร็จ.
${CWD}
ขั้นตอน:
1. git checkout main && git pull. สร้าง branch ai/${task.id.toLowerCase()}-<ชื่อสั้น>.
2. เขียนโค้ดเฉพาะงานนี้ ตามสเปกของ ${task.id} ใน TASKS.md. รัน lint + test + typecheck จนทุกข้อใต้ "Done when" ผ่าน. วางคำสั่งและผลจริงในสรุป.
3. ติ๊กงาน ${task.id} ใน TASKS.md บน branch + เพิ่ม 1 บรรทัดใต้ Log.
4. commit (ห้าม commit secret; ลงท้าย message ด้วย: Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>), push branch, เปิด PR ไป main หัวข้อ "${task.id}: ${task.title}" พร้อมเช็กลิสต์ว่าคนต้องตรวจอะไรบนมือถือจริง.
ห้าม push main, ห้าม merge, ห้ามเพิ่มบริการเสียเงิน, ห้ามแตะงาน [HUMAN].
ถ้าติด (ต้อง secret/บัญชี/สเปกไม่ชัด) ใส่บรรทัด BLOCKED: ใต้งาน เปิด draft PR เท่าที่ทำได้ แล้วหยุด — รายงานใน blocked.
ส่งข้อมูลตาม schema.`,
    { phase: "ลงมือ", label: `build:${task.id}`, model: MODEL[task.tier] ?? MODEL.sonnet, schema: BUILD_SCHEMA },
  );
  if (!build) { log(`${task.id}: build ล้มเหลว`); continue; }

  phase("ตรวจงาน");
  const v = await agent(
    `คุณเป็น QA ของ kiw-mai-son. ตรวจงาน ${task.id}: ${task.title}.
${CWD}
ดู branch ${build.branch} และ PR (${build.prUrl || "ยังไม่มีลิงก์"}) เทียบกับหัวข้อ "Done when" ของ ${task.id} ใน TASKS.md.
checkout branch นั้นแล้วรัน test ซ้ำเองเพื่อยืนยัน. ตัดสินตรงไปตรงมา: ตรงครบไหม, มีอะไรต้องแก้, verdict. ส่งข้อมูลตาม schema.`,
    { phase: "ตรวจงาน", label: `verify:${task.id}`, model: MODEL.sonnet, schema: VERIFY_SCHEMA },
  );
  let merged = false;
  // ---- MD ปิดงาน: merge เฉพาะ PR ที่ QA ผ่าน + ไม่มี blocker + CI เขียว -------
  if (AUTO_MERGE && v && v.verdict === "พร้อมรีวิว" && v.meetsDoneWhen && !build.blocked && build.prUrl) {
    phase("ปิดงาน (MD)");
    const md = await agent(
      `คุณเป็น MD/หัวหน้าทีม kiw-mai-son. งาน ${task.id} ผ่าน QA แล้ว (verdict พร้อมรีวิว).
${CWD}
จัดการ PR ${build.prUrl} (branch ${build.branch}) ให้เข้า main:
1. รอ CI ให้เขียวก่อน: gh pr checks ${build.prUrl} --watch
2. ถ้า branch ตามหลัง main ลอง  gh pr update-branch ก่อน. ถ้าชน conflict และ **ไฟล์ที่ชนมีแค่ TASKS.md** ให้แก้เองแบบ union: checkout branch, merge origin/main, ใน TASKS.md เก็บเครื่องหมาย [x] ของทุกงานที่ฝั่งใดฝั่งหนึ่งติ๊ก และเก็บบรรทัด Log ของทั้งสองฝั่ง (ลบ marker <<<< ==== >>>>), commit (--no-edit), push. ถ้าไฟล์อื่นชนด้วย อย่าฝืน.
3. เมื่อ branch up-to-date และ CI เขียวทั้งหมด → gh pr merge ${build.prUrl} --squash --delete-branch
ห้าม merge ถ้า CI ไม่เขียว หรือมี conflict ในไฟล์โค้ด — รายงาน merged=false พร้อมเหตุผลใน note และปล่อย PR ไว้ให้คนดู.
ส่งข้อมูลตาม schema.`,
      { phase: "ปิดงาน (MD)", label: `merge:${task.id}`, model: MODEL.opus, schema: MERGE_SCHEMA },
    );
    merged = !!md?.merged;
    log(`${task.id}: ${merged ? "merged เข้า main แล้ว" : "ยังไม่ merge — " + (md?.note ?? "ไม่ทราบสาเหตุ")}`);
  }
  if (v) verify.push({ ...v, branch: build.branch, prUrl: build.prUrl, blocked: build.blocked, merged });
}

// ---- Phase 4: สรุป (Opus) ----------------------------------------------------
phase("สรุป");
const summary = await agent(
  `คุณเป็นหัวหน้าทีม kiw-mai-son. นี่คือผลการตรวจงานรอบนี้ (JSON):
${JSON.stringify(verify, null, 2)}

เขียนสรุปสั้น ภาษาไทย ให้เจ้าของโปรเจกต์:
- งานไหน merged เข้า main แล้ว (field merged=true)
- งานไหน "พร้อมรีวิว แต่ยังไม่ merged" (ลิงก์ PR) และต้องเช็กอะไรบนมือถือจริง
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
