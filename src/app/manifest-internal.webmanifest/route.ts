import { INTERNAL_MANIFEST, manifestResponse } from "@/lib/pwa";

export const dynamic = "force-static";
export const GET = () => manifestResponse(INTERNAL_MANIFEST);
