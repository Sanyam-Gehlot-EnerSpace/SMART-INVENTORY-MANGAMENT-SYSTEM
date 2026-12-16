import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

abstract class PhotoPickerService {
  Future<String?> pickImagePath({required bool fromCamera});
}

class DevicePhotoPickerService implements PhotoPickerService {
  DevicePhotoPickerService([ImagePicker? picker])
      : _picker = picker ?? ImagePicker();

  static const int maxUploadBytes = 4 * 1024 * 1024;

  final ImagePicker _picker;

  @override
  Future<String?> pickImagePath({required bool fromCamera}) async {
    final source = fromCamera ? ImageSource.camera : ImageSource.gallery;
    final file = await _picker.pickImage(
      source: source,
      imageQuality: 80,
      maxWidth: 1600,
    );
    if (file == null) return null;

    final bytes = await File(file.path).length();
    if (bytes <= maxUploadBytes) {
      return file.path;
    }

    throw const FormatException(
      'Selected image exceeds the 4 MB upload limit. Please pick a smaller image.',
    );
  }
}

final photoPickerServiceProvider = Provider<PhotoPickerService>((ref) {
  return DevicePhotoPickerService();
});
