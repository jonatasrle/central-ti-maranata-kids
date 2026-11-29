type ClassLink = { id: string; name?: string; active?: boolean };

function nameSlug(name = "") {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "turma";
}

export function classRequestSlug(row: ClassLink, classes: ClassLink[]) {
  const slug = nameSlug(row.name);
  // The reserved double hyphen keeps equal names unambiguous, even with punctuation/accents.
  if (classes.some(other => other.active !== false && other.id !== row.id && nameSlug(other.name) === slug)) {
    const suffix = Array.from(new TextEncoder().encode(row.id), byte => byte.toString(16).padStart(2, "0")).join("");
    return slug + "--" + suffix;
  }
  return slug;
}

export function classRequestPath(row: ClassLink, classes: ClassLink[]) {
  return "/solicitar/" + classRequestSlug(row, classes);
}

export function publicRequestContext(pathname: string, search: string) {
  const params = new URLSearchParams(search);
  const route = /^\/solicitar(?:\/([^/]+))?\/?$/.exec(pathname);
  let slug = "";
  try { slug = decodeURIComponent(route?.[1] || ""); } catch { slug = "invalid"; }
  return { isPublic: !!route || params.get("publico") === "1", slug,
    legacyClassId: params.get("classe") || "" };
}

export function resolvePublicClass(context: ReturnType<typeof publicRequestContext>, classes: ClassLink[]) {
  const row = context.slug
    ? classes.find(row => classRequestSlug(row, classes) === context.slug)
    : classes.find(row => row.id === context.legacyClassId);
  return row?.active ? row.id : "";
}
