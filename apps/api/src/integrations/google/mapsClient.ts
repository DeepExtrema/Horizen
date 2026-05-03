import { requireMapsFieldMask } from "./providerSafety.js";

export interface RoutesInput {
  originPlaceId: string;
  destinationPlaceId: string;
  fieldMask: string[];
}

export function buildRoutesComputeRequest(input: RoutesInput) {
  return {
    body: {
      origin: { placeId: input.originPlaceId },
      destination: { placeId: input.destinationPlaceId },
      travelMode: "DRIVE"
    },
    headers: {
      "X-Goog-FieldMask": requireMapsFieldMask(input.fieldMask)
    }
  };
}
