import { NativeModule, requireOptionalNativeModule } from "expo";
import type {
  PockaNearbyModuleEvents,
  NearbyPermissions,
} from "./PockaNearby.types";
declare class PockaNearbyModule extends NativeModule<PockaNearbyModuleEvents> {
  requestPermissions(): Promise<NearbyPermissions>;
  start(code: string): Promise<void>;
  stop(): Promise<void>;
  notifyExchangeStarted(code: string, exchangeId: string): Promise<void>;
}
export default requireOptionalNativeModule<PockaNearbyModule>("PockaNearby");
