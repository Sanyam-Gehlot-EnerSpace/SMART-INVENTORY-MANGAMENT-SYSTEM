enum LocationType {
  warehouse('WAREHOUSE'),
  store('STORE'),
  damage('DAMAGE'),
  quarantine('QUARANTINE');

  const LocationType(this.value);
  final String value;

  static LocationType fromString(String raw) {
    return LocationType.values.firstWhere(
      (e) => e.value == raw,
      orElse: () => LocationType.warehouse,
    );
  }
}

class Location {
  const Location({
    required this.id,
    required this.name,
    required this.code,
    required this.type,
    required this.active,
    required this.allowNegative,
  });

  final String id;
  final String name;
  final String code;
  final LocationType type;
  final bool active;
  final bool allowNegative;

  factory Location.fromJson(Map<String, dynamic> json) {
    return Location(
      id: json['id'] as String,
      name: json['name'] as String,
      code: json['code'] as String,
      type: LocationType.fromString(json['type'] as String),
      active: json['active'] as bool,
      allowNegative: json['allowNegative'] as bool,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'name': name,
      'code': code,
      'type': type.value,
      'active': active,
      'allowNegative': allowNegative,
    };
  }
}
