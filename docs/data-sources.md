# Data sources

All datasets are published by NHTSA's Office of Defects Investigation (ODI) and are
**public domain** (U.S. government work). Bulk files are refreshed regularly.

| Dataset | Download | Data dictionary | What's in it |
| --- | --- | --- | --- |
| Complaints | [`cmpl/FLAT_CMPL.zip`](https://static.nhtsa.gov/odi/ffdd/cmpl/FLAT_CMPL.zip) | [`CMPL.txt`](https://static.nhtsa.gov/odi/ffdd/cmpl/CMPL.txt) | Owner-reported problems: vehicle, component, free-text description, crash/fire/injury flags |
| Recalls | [`rcl/FLAT_RCL_POST_2010.zip`](https://static.nhtsa.gov/odi/ffdd/rcl/FLAT_RCL_POST_2010.zip) (pre-2010 archives also listed) | [`RCL.txt`](https://static.nhtsa.gov/odi/ffdd/rcl/RCL.txt) | Recall campaigns: affected vehicles, defect summary, consequence, remedy |
| Service bulletins (TSBs) | Per-period zips, e.g. [`tsbs/TSBS_RECEIVED_2025-2026.zip`](https://static.nhtsa.gov/odi/ffdd/tsbs/TSBS_RECEIVED_2025-2026.zip) | [`TSBS.txt`](https://static.nhtsa.gov/odi/ffdd/tsbs/TSBS.txt) | Technical service bulletins |
| Manufacturer communications | Per-period zips, e.g. [`tsbs/MFR_COMMS_RECEIVED_2025-2026.zip`](https://static.nhtsa.gov/odi/ffdd/tsbs/MFR_COMMS_RECEIVED_2025-2026.zip) | same | Other manufacturer communications to dealers/owners |

Base URL: `https://static.nhtsa.gov/odi/ffdd/`. File names change over time (verified Nov 2026), so
check the [NHTSA Datasets and APIs](https://www.nhtsa.gov/nhtsa-datasets-and-apis) page when
writing the downloader. Older docs still point at `www-odi.nhtsa.dot.gov/downloads/folders/...`.

## Live API (for current recalls)

```
GET https://api.nhtsa.gov/recalls/recallsByVehicle?make={MAKE}&model={MODEL}&modelYear={YEAR}
GET https://api.nhtsa.gov/complaints/complaintsByVehicle?make={MAKE}&model={MODEL}&modelYear={YEAR}
```

## Scoping

The full complaints file is millions of records. Embedding all of it means several GB of
vectors, so start with a slice (e.g. model years 2012+ for a handful of makes) and grow.

## Not used (on purpose)

- Forum scrapes: terms of service and data-quality issues
- Workshop/service manuals: copyrighted
