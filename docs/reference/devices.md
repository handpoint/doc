---
title: Supported devices
sidebar_position: 1
description: All payment terminals supported by Handpoint — PAX and HiLite (DATECS). Filter by hardware feature.
hide_table_of_contents: false
---

import DeviceGallery from '@site/src/components/DeviceGallery';

# Supported devices

All Handpoint card-present integrations require a physical payment terminal.

| Family | Connection | Integration paths |
|---|---|---|
| **PAX** | Wi-Fi / 4G / Ethernet | Android SDK (native on-terminal), REST API (integrated mode) |
| **HiLite (DATECS)** | Bluetooth | Android HiLite, iOS SDK (HiLite BT), Cordova |

:::note PCI compliance
Please reference the [PCI SSC website](https://www.pcisecuritystandards.org) to adhere to all PCI and card network guidelines for your terminal deployment.
:::

:::tip Filtering by market
Use the Market filter above the gallery to show only devices deployed in a specific region. **Region** and **Deployed with** rows reflect observed production transactions (2023–2026 Handpoint data) — all devices support all acquirers in principle.
:::

<DeviceGallery />

---

## Detailed specifications

---

## HiLite (DATECS)

Bluetooth card reader manufactured by DATECS. Connects wirelessly to an Android or iOS host device running the Handpoint SDK. Comes pre-injected for the Handpoint production environment with a TEST/DEMO merchant for development. Request a device from your referring partner — see [Development hardware](/get-started/development-hardware).

### HiLite

![HiLite](pathname:///img/devices/HiLite.jpg)

| | |
|---|---|
| **TMS terminal type** | `MPED400` |
| **Region** | US / Canada + Europe |
| **Connection** | Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |
| **Integration paths** | Android HiLite, iOS SDK (HiLite BT), Cordova |
| **Deployed with** | Paysafe (US), Lloyds (EU) |

---

## PAX terminals

Android-based smart terminals. Support two integration paths: Android SDK (code runs natively on the terminal) or REST API (your POS calls the Handpoint Cloud, which commands the terminal in integrated mode). Production terminals reject unsigned APKs — a debug terminal is required for SDK development. See [Debug terminal](/get-started/development-hardware).

### PAX A920

![PAX A920](pathname:///img/devices/PAXA920.png)

| | |
|---|---|
| **TMS terminal type** | `PAXA920` |
| **Region** | US / Canada + Europe |
| **Form factor** | Handheld smart terminal with printer |
| **Connectivity** | Wi-Fi 2.4GHz, 4G, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |
| **Handpoint Android SDK** | v6.6.7+ |
| **Deployed with** | Paysafe (US), emerchantpay (EU) |

---

### PAX A920 Pro

![PAX A920 Pro](pathname:///img/devices/PAXA920PRO.png)

| | |
|---|---|
| **TMS terminal type** | `PAXA920PRO` |
| **Region** | US / Canada + Europe |
| **Form factor** | Handheld smart terminal with printer |
| **Connectivity** | Wi-Fi 2.4/5GHz, 4G, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |
| **Handpoint Android SDK** | v6.6.7+ |
| **Deployed with** | Paysafe (US), emerchantpay (EU) |

---

### PAX A920 MAX

![PAX A920 MAX](pathname:///img/devices/PAXA920MAX.jpg)

| | |
|---|---|
| **TMS terminal type** | `PAXA920MAX` |
| **Region** | US / Canada + Europe |
| **Form factor** | Handheld smart terminal with printer (large screen) |
| **Connectivity** | Wi-Fi 2.4/5GHz, 4G, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |

---

### PAX A930

![PAX A930](pathname:///img/devices/PAXA930.png)

| | |
|---|---|
| **TMS terminal type** | `PAXA930` |
| **Region** | US / Canada + Europe |
| **Form factor** | Handheld smart terminal with printer |
| **Connectivity** | Wi-Fi 2.4/5GHz, 4G, 5G, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |

---

### PAX A910 / A910S

![PAX A910S](pathname:///img/devices/PAXA910S.jpg)

| | |
|---|---|
| **TMS terminal types** | `PAXA910`, `PAXA910S` |
| **Region** | Europe |
| **Form factor** | Handheld smart terminal with printer |
| **Connectivity** | Wi-Fi 2.4GHz, 4G, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |

---

### PAX A80

![PAX A80](pathname:///img/devices/PAXA80.png)

| | |
|---|---|
| **TMS terminal type** | `PAXA80` |
| **Region** | US / Canada + Europe |
| **Form factor** | Countertop smart terminal with printer |
| **Connectivity** | Wi-Fi 2.4GHz, Ethernet, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |
| **Handpoint Android SDK** | v6.7.0+ |

---

### PAX A800

![PAX A800](pathname:///img/devices/PAXA800.jpg)

| | |
|---|---|
| **TMS terminal type** | `PAXA800` |
| **Region** | US / Canada + Europe |
| **Form factor** | Countertop smart terminal with printer (large screen) |
| **Connectivity** | Wi-Fi 2.4GHz, Ethernet, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |
| **Handpoint Android SDK** | v7.1001.0+ |

---

### PAX A8700

![PAX A8700](pathname:///img/devices/PAXA8700.jpg)

| | |
|---|---|
| **TMS terminal type** | `PAXA8700` |
| **Region** | Europe |
| **Form factor** | Countertop smart terminal with printer |
| **Connectivity** | Wi-Fi 2.4/5GHz, 4G, Ethernet, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |

---

### PAX A8900

![PAX A8900](pathname:///img/devices/PAXA8900.jpg)

| | |
|---|---|
| **TMS terminal type** | `PAXA8900` |
| **Region** | Europe |
| **Form factor** | Countertop smart terminal with printer |
| **Connectivity** | Wi-Fi 2.4/5GHz, 4G, Ethernet, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |

---

### PAX A6630 / A6650

![PAX A6630](pathname:///img/devices/PAXA6630.jpg)
![PAX A6650](pathname:///img/devices/PAXA6650.jpg)

| | |
|---|---|
| **TMS terminal types** | `PAXA6630`, `PAXA6650` |
| **Region** | US / Canada (A6650 observed in production) |
| **Form factor** | Handheld smart terminal (no printer) |
| **Connectivity** | Wi-Fi 2.4/5GHz, 4G, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |
| **Handpoint Android SDK** | v7.1011.0+ (A6630) |

---

### PAX A60

![PAX A60](pathname:///img/devices/PAXA60.png)

| | |
|---|---|
| **TMS terminal type** | `PAXA60` |
| **Region** | US / Canada |
| **Form factor** | Compact handheld terminal (no printer) |
| **Connectivity** | Wi-Fi 2.4GHz, 4G, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |

---

### PAX A35

![PAX A35](pathname:///img/devices/PAXA35.jpg)

| | |
|---|---|
| **TMS terminal type** | `PAXA35` |
| **Region** | US / Canada + Europe |
| **Form factor** | Compact handheld terminal (no printer) |
| **Connectivity** | Wi-Fi 2.4GHz, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |
| **Handpoint Android SDK** | v6.7.0+ |
| **Deployed with** | EPI (US), emerchantpay (EU) |

---

### PAX A50 / A50S

![PAX A50](pathname:///img/devices/PAXA50.png)

| | |
|---|---|
| **TMS terminal types** | `PAXA50`, `PAXA50S` |
| **Region** | Europe |
| **Form factor** | Compact handheld terminal (no printer) |
| **Connectivity** | Wi-Fi 2.4GHz, 4G, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |

---

### PAX A30

![PAX A30](pathname:///img/devices/PAXA30.png)

| | |
|---|---|
| **TMS terminal type** | `PAXA30` *(TMS inconsistency: currently stored as `PAX30` — being corrected)* |
| **Region** | US / Canada + Europe |
| **Form factor** | Entry-level smart terminal (no printer) |
| **Connectivity** | Wi-Fi 2.4GHz, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |

---

### PAX A77

![PAX A77](pathname:///img/devices/PAXA77.png)

| | |
|---|---|
| **TMS terminal type** | `PAXA77` |
| **Region** | US / Canada |
| **Form factor** | Handheld smart terminal with printer |
| **Connectivity** | Wi-Fi 2.4GHz, 4G, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |

---

### PAX A960

![PAX A960](pathname:///img/devices/PAXA960.jpg)

| | |
|---|---|
| **TMS terminal type** | `PAXA960` |
| **Region** | Europe |
| **Form factor** | Handheld smart terminal with printer |
| **Connectivity** | Wi-Fi 2.4/5GHz, 4G, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |

---

### PAX ARIES6 / ARIES8

![PAX ARIES6](pathname:///img/devices/PAXAR6.png)
![PAX ARIES8](pathname:///img/devices/PAXAR8.png)

| | |
|---|---|
| **TMS terminal types** | `PAXARIES6`, `PAXARIES8` |
| **Region** | Europe |
| **Form factor** | Biometric smart terminal (fingerprint reader) |
| **Connectivity** | Wi-Fi 2.4/5GHz, 4G, Ethernet, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe, fingerprint |

---

### PAX E500 / E700

![PAX E500](pathname:///img/devices/PAXE500.png)
![PAX E700](pathname:///img/devices/PAXE700.png)

| | |
|---|---|
| **TMS terminal types** | `PAXE500`, `PAXE700` |
| **Form factor** | ECR / integrated POS terminal |
| **Connectivity** | Wi-Fi 2.4GHz, Ethernet |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |
| **Note** | E700 includes built-in printer; E500 does not |

---

### PAX E800 *(end of life)*

![PAX E800](pathname:///img/devices/PAXE800.png)

:::danger End of life
The PAX E800 has reached end of life. Now is the perfect time to upgrade to PAX's innovative **Elys Workstation** — the PAX A3700 combined with the L1400 tablet. Please reference the [PCI SSC website](https://www.pcisecuritystandards.org) to adhere to all PCI and card network guidelines.
:::

| | |
|---|---|
| **TMS terminal type** | `PAXE800` |
| **Form factor** | ECR / integrated POS terminal with printer |
| **Connectivity** | Wi-Fi 2.4GHz, Ethernet |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |
| **Replacement** | PAX A3700 + L1400 (Elys Workstation) |

---

### PAX IM25 / IM30

![PAX IM25](pathname:///img/devices/PAXIM25.jpg)
![PAX IM30](pathname:///img/devices/PAXIM30.png)

| | |
|---|---|
| **TMS terminal types** | `PAXIM25`, `PAXIM30` |
| **Region** | US / Canada + Europe |
| **Form factor** | Integrated module / OEM (no printer) |
| **Connectivity** | IM25: Wi-Fi 2.4GHz, 4G · IM30: Wi-Fi 2.4GHz, Ethernet |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |
| **Handpoint Android SDK** | IM25: v7.1009.5+ |
| **Deployed with** | IM30: emerchantpay (EU) |

---

### PAX A3700 *(Elys Workstation)*

![PAX A3700](pathname:///img/devices/PAXA3700.jpg)

| | |
|---|---|
| **TMS terminal type** | `PAXA3700` |
| **Region** | US / Canada |
| **Form factor** | Portable countertop terminal with printer |
| **Connectivity** | Wi-Fi 2.4/5GHz, 4G, Ethernet, Bluetooth |
| **Card entry** | EMV chip, contactless (NFC), magnetic stripe |
| **Handpoint Android SDK** | v7.1010.6+ |
| **Note** | Part of the Elys Workstation (A3700 + L1400 tablet) — recommended upgrade for E800 |


