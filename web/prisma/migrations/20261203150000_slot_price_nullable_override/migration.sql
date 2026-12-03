-- ClassSlot.price: gia phong rieng cua slot (NULL = dung room.defaultPrice).
-- Chi Anh van 9 chuyen A khac gia mac dinh (Hoi truong 800.000d thay vi 1.100.000d).
ALTER TABLE "class_slots" ADD COLUMN "price" INTEGER;

-- SessionOverride.classSessionId: nullable. Override goc id=2 (AV12 huy 30/08)
-- co classSessionId NULL — giu NULL nguyen trang (tinh la orphan).
ALTER TABLE "session_overrides" ALTER COLUMN "classSessionId" DROP NOT NULL;
