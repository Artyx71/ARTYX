import { assetPath } from "../../../shared/asset";
import { beaconAttack } from "../model/epilogue";
import { prepareScore } from "./score";
import { prepareExpeditionAudio } from "./expedition";

let stems: Promise<ArrayBuffer[]> | undefined;

export function prepareAudio() {
	stems ??= Promise.all(["drone", "metal", "pulse", "surface-swell", "humpback-song", "gull-flight"].map(async (name) => {
		const response = await fetch(assetPath("/audio/" + name + ".ogg"));
		if (!response.ok) throw new Error("Недоступна дорожка " + name);
		return response.arrayBuffer();
	})).catch((error: unknown) => {
		stems = undefined;
		throw error;
	});
	return Promise.all([stems, prepareExpeditionAudio(), prepareScore(beaconAttack)]).then(([legacy]) => legacy);
}
