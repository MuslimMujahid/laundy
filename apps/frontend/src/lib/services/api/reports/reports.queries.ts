import { queryOptions } from "@tanstack/react-query";
import { getReport, type ReportVariables } from "./reports.api";

export const reportQueryOptions = (variables: ReportVariables) =>
  queryOptions({
    queryKey: ["reports", variables],
    queryFn: () => getReport(variables),
    refetchInterval: 5 * 60_000,
  });
