import { api } from "@/server/guard";
import { UserError } from "@/server/tasks";
import { saveImage, savePhoto } from "@/server/uploads";

export const POST = api(async (request) => {
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new UserError("Arquivo ausente");
  const kind = form.get("kind");
  return { name: kind === "photo" || kind === "profile" ? await savePhoto(file, kind) : await saveImage(file) };
});
