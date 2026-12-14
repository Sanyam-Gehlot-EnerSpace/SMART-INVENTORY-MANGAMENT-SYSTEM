import 'package:permission_handler/permission_handler.dart';

enum CameraPermissionState {
  unknown,
  prompt,
  granted,
  denied,
  permanentlyDenied,
}

abstract class CameraPermissionService {
  Future<CameraPermissionState> checkStatus();
  Future<CameraPermissionState> requestPermission();
  Future<bool> openSettings();
}

class DeviceCameraPermissionService implements CameraPermissionService {
  @override
  Future<CameraPermissionState> checkStatus() async {
    final status = await Permission.camera.status;
    return _mapStatus(status, initialCheck: true);
  }

  @override
  Future<CameraPermissionState> requestPermission() async {
    final status = await Permission.camera.request();
    return _mapStatus(status, initialCheck: false);
  }

  @override
  Future<bool> openSettings() => openAppSettings();

  CameraPermissionState _mapStatus(
    PermissionStatus status, {
    required bool initialCheck,
  }) {
    if (status.isGranted || status.isLimited) {
      return CameraPermissionState.granted;
    }
    if (status.isPermanentlyDenied || status.isRestricted) {
      return CameraPermissionState.permanentlyDenied;
    }
    if (initialCheck && status.isDenied) {
      return CameraPermissionState.prompt;
    }
    return CameraPermissionState.denied;
  }
}
