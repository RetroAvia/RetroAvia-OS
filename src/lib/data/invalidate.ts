import type { QueryClient } from "@tanstack/react-query"

export const ROS_KEYS = {
  orders: [["ros", "orders"], ["ros", "order-items"], ["ros", "transactions"], ["ros", "customers"], ["ros", "materials"], ["ros", "stock-movements"]],
  inventory: [["ros", "materials"], ["ros", "products"], ["ros", "bom"], ["ros", "suppliers"], ["ros", "stock-movements"]],
  shipments: [["ros", "shipments"], ["ros", "orders"], ["ros", "materials"], ["ros", "stock-movements"]],
  finance: [["ros", "transactions"], ["ros", "orders"]],
  viral: [["ros", "content"], ["ros", "content-metrics"], ["ros", "hooks"]],
  channels: [["ros", "templates"], ["ros", "customers"], ["ros", "orders"]],
} as const

export function invalidateRosKeys(qc: QueryClient, groups: ReadonlyArray<readonly string[]>): void {
  for (const key of groups) {
    void qc.invalidateQueries({ queryKey: [...key] })
  }
}
