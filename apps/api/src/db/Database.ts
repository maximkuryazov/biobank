import { ActionLog } from "./schemas/ActionLog.js";
import { AliquotDraft } from "./schemas/AliquotDraft.js";
import { BiobankStorage } from "./schemas/BiobankStorage.js";
import { BiomaterialType } from "./schemas/BiomaterialType.js";
import { Location } from "./schemas/Location.js";
import { Project } from "./schemas/Project.js";
import { Sample } from "./schemas/Sample.js";
import { SampleImportError, SampleImportJob } from "./schemas/SampleImportJob.js";
import { Stand } from "./schemas/Stand.js";
import { Status } from "./schemas/Status.js";
import { AliquotLock } from "./schemas/Locks.js";
import { Transfer } from "./schemas/Transfer.js";

export const Database = {
  samples: Sample,
  sampleImportJobs: SampleImportJob,
  sampleImportErrors: SampleImportError,
  projects: Project,
  stands: Stand,
  transfers: Transfer,
  locations: Location,
  statuses: Status,
  biomaterialTypes: BiomaterialType,
  biobankStorages: BiobankStorage,
  aliquotLocks: AliquotLock,         
  actionLogs: ActionLog,
  aliquotDrafts: AliquotDraft,
};
