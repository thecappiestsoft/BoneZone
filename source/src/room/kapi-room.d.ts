/** Typy używanej części biblioteki CappyRoom (kapi-room.js, bez zmian w stosunku do oryginału). */
export interface Person { id: string; nick: string; online: boolean }
export interface RoomMessage { from: string; person: Person; type: string; data: unknown; reply: (v: unknown) => void; reject: (why: string) => void }
export interface Emitter { on(ev: string, fn: (x: never) => void): () => void }
export interface Doc { set(k: string, v: unknown): void; get(k: string): unknown; clear(): void; ready?: boolean }
export interface HostRoom extends Emitter {
  code: string; displayCode: string; joinUrl: string; joinAddress: string; locked: boolean; status: string; online: number; people: Person[]; hostData: unknown; doc: Doc;
  setState(v: unknown): void; setData(id: string, v: unknown): void; setHostData(v: unknown): void; setLocked(v: boolean): void; kick(id: string): void; end(): void;
}
export interface GuestRoom extends Emitter {
  code: string; status: string; state: unknown; data: unknown; me: { nick: string } | null; doc: Doc;
  send(type: string, data: unknown): Promise<unknown>; leave(): void;
}
export interface Lib {
  create(o: object): Promise<HostRoom>; resumeHost(o: object): Promise<HostRoom | null>; resumeJoin(o: object): Promise<GuestRoom | null>;
  parseJoin(text: string): { code: string } | null; errorText(e: unknown, lang: string): string; cleanText(text: string, max: number): string;
  ui: {
    host(el: Element, room: HostRoom, o: object): { destroy(): void };
    people(el: Element, room: HostRoom, o: object): { destroy(): void };
    join(el: Element, cfg: object, o: object): { submit(): void; destroy(): void };
  };
}
declare const lib: Lib;
export default lib;
