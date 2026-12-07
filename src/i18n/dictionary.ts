import { getMessages } from "next-intl/server";
import type messages from "../../messages/es.json";

/** Every message of one language, with the shape of messages/es.json. */
export type Dictionary = typeof messages;

/**
 * The whole dictionary of the current language, for Server Components that hand structured
 * copy (lists, cards, labels) to a client island as props. Only the slice a component needs
 * is passed on, so the browser never receives the full message file.
 */
export const getDictionary = async () => (await getMessages()) as unknown as Dictionary;
