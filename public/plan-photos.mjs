export const planPhotoLimit = 15;
export const planPhotoSize = 24000;

export function normalizePlanPhotos(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, planPhotoLimit).flatMap(photo => (
    typeof photo?.src === "string" && photo.src.length <= planPhotoSize &&
      /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(photo.src)
      ? [{src: photo.src, caption: String(photo.caption ?? "").slice(0, 180)}] : []
  ));
}

export function withPlanPhotos(value, photos, include = true) {
  const {photos: _old, ...fields} = value;
  const clean = include ? normalizePlanPhotos(photos) : [];
  return clean.length ? {...fields, photos: clean} : fields;
}
