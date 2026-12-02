import { manifestResponse, SOPIR_MANIFEST } from "@/lib/pwa";

export const dynamic = "force-static";
export const GET = () => manifestResponse(SOPIR_MANIFEST);
