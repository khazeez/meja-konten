import { metadataSumber } from "@/lib/oauth";
export const dynamic = "force-dynamic";
export const GET = () => Response.json(metadataSumber());
