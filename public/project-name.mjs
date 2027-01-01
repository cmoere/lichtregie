export const projectNameLimit = 140;

export function cleanProjectName(value, suffix = "") {
  const name = typeof value === "string" ? value.trim() : "";
  return name.slice(0, projectNameLimit - suffix.length).replace(/[\uD800-\uDBFF]$/, "") + suffix;
}

export const projectNameField = {maxLength: projectNameLimit, showCount: true};
