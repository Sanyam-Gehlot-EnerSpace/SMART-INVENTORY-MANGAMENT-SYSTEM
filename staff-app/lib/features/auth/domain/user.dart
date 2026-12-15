import '../../../core/theme/app_theme_palette.dart';

enum Role {
  admin('ADMIN'),
  staff('STAFF');

  const Role(this.value);
  final String value;

  static Role fromString(String raw) {
    return Role.values.firstWhere(
      (e) => e.value == raw,
      orElse: () => Role.staff,
    );
  }
}

enum UserStatus {
  active('ACTIVE'),
  inactive('INACTIVE'),
  blocked('BLOCKED'),
  locked('LOCKED');

  const UserStatus(this.value);
  final String value;

  static UserStatus fromString(String raw) {
    return UserStatus.values.firstWhere(
      (e) => e.value == raw,
      orElse: () => UserStatus.active,
    );
  }
}

class Permissions {
  const Permissions({
    required this.viewCost,
    required this.editItems,
    required this.createTransfers,
    required this.exportData,
    required this.printLabels,
    required this.approveSmallAdjustments,
    required this.approvalLimitQty,
  });

  final bool viewCost;
  final bool editItems;
  final bool createTransfers;
  final bool exportData;
  final bool printLabels;
  final bool approveSmallAdjustments;
  final num approvalLimitQty;

  factory Permissions.fromJson(Map<String, dynamic> json) {
    return Permissions(
      viewCost: json['viewCost'] as bool? ?? false,
      editItems: json['editItems'] as bool? ?? false,
      createTransfers: json['createTransfers'] as bool? ?? false,
      exportData: json['exportData'] as bool? ?? false,
      printLabels: json['printLabels'] as bool? ?? false,
      approveSmallAdjustments:
          json['approveSmallAdjustments'] as bool? ?? false,
      approvalLimitQty: json['approvalLimitQty'] as num? ?? 0,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'viewCost': viewCost,
      'editItems': editItems,
      'createTransfers': createTransfers,
      'exportData': exportData,
      'printLabels': printLabels,
      'approveSmallAdjustments': approveSmallAdjustments,
      'approvalLimitQty': approvalLimitQty,
    };
  }
}

class User {
  const User({
    required this.id,
    required this.name,
    required this.email,
    this.phone,
    required this.role,
    required this.status,
    required this.mustChangePassword,
    this.twoFactorEnabled = false,
    this.theme = UserTheme.classic,
    required this.permissions,
    required this.locationIds,
  });

  final String id;
  final String name;
  final String email;
  final String? phone;
  final Role role;
  final UserStatus status;
  final bool mustChangePassword;
  final bool twoFactorEnabled;
  final UserTheme theme;
  final Permissions permissions;
  final List<String> locationIds;

  factory User.fromJson(Map<String, dynamic> json) {
    return User(
      id: json['id'] as String,
      name: json['name'] as String,
      email: json['email'] as String,
      phone: json['phone'] as String?,
      role: Role.fromString(json['role'] as String),
      status: UserStatus.fromString(json['status'] as String),
      mustChangePassword: json['mustChangePassword'] as bool? ?? false,
      twoFactorEnabled: json['twoFactorEnabled'] as bool? ?? false,
      theme: UserTheme.fromString(json['theme'] as String?),
      permissions: Permissions.fromJson(
        json['permissions'] as Map<String, dynamic>,
      ),
      locationIds: (json['locationIds'] as List<dynamic>? ?? [])
          .map((e) => e as String)
          .toList(),
    );
  }

  User copyWith({
    bool? mustChangePassword,
    bool? twoFactorEnabled,
    UserTheme? theme,
  }) {
    return User(
      id: id,
      name: name,
      email: email,
      phone: phone,
      role: role,
      status: status,
      mustChangePassword: mustChangePassword ?? this.mustChangePassword,
      twoFactorEnabled: twoFactorEnabled ?? this.twoFactorEnabled,
      theme: theme ?? this.theme,
      permissions: permissions,
      locationIds: locationIds,
    );
  }
}
