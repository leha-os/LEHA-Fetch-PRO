/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */
import { dispatch } from "./downloader.js";
export const run = (action,id) => dispatch({action,id});
