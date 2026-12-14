import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

abstract class PhotoPickerService {
  Future<String?> pickImagePath({required bool fromCamera});
}

class DevicePhotoPickerService implements PhotoPickerService {
  DevicePhotoPickerService([ImagePicker? picker])
      : _picker = picker ?? ImagePicker();

  final ImagePicker _picker;

  @override
  Future<String?> pickImagePath({required bool fromCamera}) async {
    final file = await _picker.pickImage(
      source: fromCamera ? ImageSource.camera : ImageSource.gallery,
      imageQuality: 80,
      maxWidth: 1600,
    );
    return file?.path;
  }
}

final photoPickerServiceProvider = Provider<PhotoPickerService>((ref) {
  return DevicePhotoPickerService();
});
