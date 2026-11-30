import { assetPath } from "../../../../shared/asset";

export const cinematicPreview = process.env.NEXT_PUBLIC_CINEMATIC_PREVIEW !== "0";
export const cinematicAsset = (name: string) => assetPath(`/models/cinematic/${name}`);
export const iceModelPath = cinematicPreview ? assetPath("/models/asset-redesign/iceberg.glb") : assetPath("/models/iceberg.glb");
