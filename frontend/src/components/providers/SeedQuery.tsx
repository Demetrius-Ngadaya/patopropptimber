"use client";

import { useState } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";

/**
 * Puts data the server already fetched into the browser's query cache, so the
 * component that asks for it renders at once instead of waiting for a request.
 */
export function SeedQuery({ queryKey, data }: { queryKey: QueryKey; data: unknown }) {
  const client = useQueryClient();
  useState(() => {
    if (data !== undefined && client.getQueryData(queryKey) === undefined) client.setQueryData(queryKey, data);
    return null;
  });
  return null;
}
