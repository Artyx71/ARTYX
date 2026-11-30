import { assetPath } from "../../../../shared/asset";

export const cinematicPreview = process.env.NEXT_PUBLIC_CINEMATIC_PREVIEW === "1";
export const iceModelPath = assetPath(cinematicPreview
	? "/cinematic-preview/iceberg-v3.glb"
	: "/models/iceberg.glb");
