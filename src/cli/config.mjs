import {
  SECTIONS, configPath, hideSection, readNav, resetNav, setDefault, setOrder,
  unhideSection, writeNav,
} from "../lib/config/navigation.mjs";

function printConfig(nav) {
  const width = 8;
  const row = (label, value) => `${label.padEnd(width)}  ${value}`;
  console.log(row("Config", configPath()));
  console.log(row("Order", nav.order.join(", ")));
  console.log(row("Default", nav.default || "auto"));
  console.log(row("Hidden", nav.hidden.length ? nav.hidden.join(", ") : "none"));
}

export async function runConfig(args) {
  const [sub, ...rest] = args;
  if (!sub) {
    printConfig(await readNav());
    return;
  }

  if (sub === "reset") {
    if (rest.length) throw new Error("config reset takes no arguments");
    const file = await resetNav();
    process.stdout.write(`leaf: reset ${file}\n`);
    return;
  }

  const nav = await readNav();
  let next;
  if (sub === "order") {
    if (!rest.length) throw new Error(`config order needs one or more sections: ${SECTIONS.join(", ")}`);
    next = setOrder(nav, rest);
  } else if (sub === "default") {
    if (rest.length !== 1) throw new Error("config default needs one section");
    next = setDefault(nav, rest[0]);
  } else if (sub === "hide") {
    if (rest.length !== 1) throw new Error("config hide needs one section");
    next = hideSection(nav, rest[0]);
  } else if (sub === "unhide") {
    if (rest.length !== 1) throw new Error("config unhide needs one section");
    next = unhideSection(nav, rest[0]);
  } else {
    throw new Error(`unknown config command "${sub}"`);
  }

  await writeNav(next);
  printConfig(next);
}
