import { api } from "@/server/guard";
import { UserError } from "@/server/tasks";
import { saveImage } from "@/server/uploads";

export const POST = api(async (request) => {
  const file = (await request.formData()).get("file");
  if (!(file instanceof File)) throw new UserError("Arquivo ausente");
  return { name: await saveImage(file) };
});
