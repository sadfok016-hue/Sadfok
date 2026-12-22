// Centralized Cloud & Store Configuration (JSONBin.io)
const APP_VERSION = '3.4.0';

const STORE_CONFIG = {
  storeName: 'REx Digital Store',
  ownerLabel: 'Sadfok / REx',
  phone: '96895573743',
  defaultPin: '1234',
  paymentText: 'يرجى التحويل عبر ثواني / تحويل بنكي إلى الرقم 96895573743 ثم إرسال الطلب وانتظار التأكيد.',
  cloud: {
    binId: '6b2a15e427a63f3294d3243e',
    accessKey: '$2a$10$bRZ4zi9ACVifmdZ0ez01beFkgiro0v/A13aEKHOFtCBBQH8Q72HTO',
    masterKey: '$2a$10$2aHNtJaudiOm8Io7acCokOwBfx27Z2IbS/LtfDWB5D2IYZcb4.CRW'
  }
};

const STORAGE_KEYS = {
  db: 'rex_sadfok_store_v3',
  myOrders: 'rex_sadfok_my_order_ids_v3',
  adminAuth: 'rex_sadfok_admin_auth_v3'
};
