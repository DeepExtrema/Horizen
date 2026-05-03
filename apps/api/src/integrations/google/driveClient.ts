export interface DriveCapabilities {
  canShare: boolean;
}

export function ensureDrivePermissionUpdateAllowed(capabilities: DriveCapabilities): void {
  if (!capabilities.canShare) {
    throw new Error("drive_file_cannot_be_shared");
  }
}
