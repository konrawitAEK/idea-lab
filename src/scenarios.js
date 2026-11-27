// Scenario registry. Each scenario = audience spec + one or more offers to test.
// Add a scenario by dropping a JSON file in /scenarios and listing it here.

export const SCENARIO_FILES = [
  "salon-owners.json",
  "generic-consumer.json",
];

export async function loadScenarios(basePath = "../scenarios/") {
  const scenarios = [];
  for (const file of SCENARIO_FILES) {
    const res = await fetch(basePath + file);
    if (!res.ok) throw new Error(`โหลด scenario ไม่ได้: ${file} (${res.status})`);
    const data = await res.json();
    scenarios.push({ file, ...data });
  }
  return scenarios;
}
