import type { ProductModule } from '../types/storefront';
import { KeychainModule } from './keychain/KeychainModule';
import { ShadowLampModule } from './shadow-lamp/ShadowLampModule';
import { QrStandModule } from './qr-stand/QrStandModule';
import { DualTextModule } from './dual-text/DualTextModule';
import { DeskNameplateModule } from './desk-nameplate/DeskNameplateModule';
import { PetTagModule } from './pet-tag/PetTagModule';
import { CakeTopperModule } from './cake-topper/CakeTopperModule';
import { HouseNameplateModule } from './house-nameplate/HouseNameplateModule';
import { LithophaneModule } from './lithophane/LithophaneModule';
import { StorageBoxModule } from './storage-box/StorageBoxModule';
import { TwistedVaseModule } from './twisted-vase/TwistedVaseModule';
import { SoundwavePlaqueModule } from './soundwave-plaque/SoundwavePlaqueModule';
import { PhoneStandModule } from './phone-stand/PhoneStandModule';
import { KeyHolderModule } from './key-holder/KeyHolderModule';
import { BookmarkMagnetModule } from './bookmark-magnet/BookmarkMagnetModule';
import { NumberPlateKeychainModule } from './number-plate-keychain/NumberPlateKeychainModule';
import { HeadphoneStandModule } from './headphone-stand/HeadphoneStandModule';
import { CustomShapeBuilderModule } from './custom-shape/CustomShapeBuilderModule';

export const PRODUCT_MODULES: ProductModule[] = [
  CustomShapeBuilderModule,
  KeychainModule,
  ShadowLampModule,
  QrStandModule,
  DualTextModule,
  DeskNameplateModule,
  PetTagModule,
  CakeTopperModule,
  HouseNameplateModule,
  LithophaneModule,
  StorageBoxModule,
  TwistedVaseModule,
  SoundwavePlaqueModule,
  PhoneStandModule,
  KeyHolderModule,
  BookmarkMagnetModule,
  NumberPlateKeychainModule,
  HeadphoneStandModule,
];

export function getModuleById(id: string): ProductModule {
  return PRODUCT_MODULES.find((m) => m.id === id) ?? PRODUCT_MODULES[0];
}
