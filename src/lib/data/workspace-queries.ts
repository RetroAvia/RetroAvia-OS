/** Hook e query TanStack condivisi per la cache centrale di RetroAvia OS (zero richieste duplicate). */
"use client"

import { useQuery } from "@tanstack/react-query"

import { createClient } from "@/lib/supabase/client"
import type { SitePulseData } from "@/types/domain"

export function useRosSettings() {
  return useQuery({
    queryKey: ["ros", "settings"],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase.from("ros_settings").select("*").eq("id", 1).single()
      if (error) throw new Error(error.message)
      return data
    },
  })
}

export function useRosSuppliers() {
  return useQuery({
    queryKey: ["ros", "suppliers"],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("ros_suppliers")
        .select("*")
        .is("deleted_at", null)
        .order("name", { ascending: true })
      if (error) throw new Error(error.message)
      return data ?? []
    },
  })
}

export function useRosMaterials() {
  return useQuery({
    queryKey: ["ros", "materials"],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("ros_materials")
        .select("*")
        .is("deleted_at", null)
        .order("name", { ascending: true })
      if (error) throw new Error(error.message)
      return data ?? []
    },
  })
}

export function useRosProducts() {
  return useQuery({
    queryKey: ["ros", "products"],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("ros_products")
        .select("*")
        .is("deleted_at", null)
        .order("name", { ascending: true })
      if (error) throw new Error(error.message)
      return data ?? []
    },
  })
}

export function useRosBomItems() {
  return useQuery({
    queryKey: ["ros", "bom"],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase.from("ros_bom_items").select("*")
      if (error) throw new Error(error.message)
      return data ?? []
    },
  })
}

export function useRosStockMovements(limit = 60) {
  return useQuery({
    queryKey: ["ros", "stock-movements", limit],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("ros_stock_movements")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit)
      if (error) throw new Error(error.message)
      return data ?? []
    },
  })
}

export function useRosCustomers() {
  return useQuery({
    queryKey: ["ros", "customers"],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("ros_customers")
        .select("*")
        .is("deleted_at", null)
        .order("name", { ascending: true })
      if (error) throw new Error(error.message)
      return data ?? []
    },
  })
}

export function useRosOrders() {
  return useQuery({
    queryKey: ["ros", "orders"],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("ros_orders")
        .select("*")
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
      if (error) throw new Error(error.message)
      return data ?? []
    },
  })
}

export function useRosOrderItems() {
  return useQuery({
    queryKey: ["ros", "order-items"],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase.from("ros_order_items").select("*")
      if (error) throw new Error(error.message)
      return data ?? []
    },
  })
}

export function useRosShipments() {
  return useQuery({
    queryKey: ["ros", "shipments"],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("ros_shipments")
        .select("*")
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
      if (error) throw new Error(error.message)
      return data ?? []
    },
  })
}

export function useRosTransactions() {
  return useQuery({
    queryKey: ["ros", "transactions"],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("ros_transactions")
        .select("*")
        .is("deleted_at", null)
        .order("occurred_on", { ascending: false })
      if (error) throw new Error(error.message)
      return data ?? []
    },
  })
}

export function useRosHooks() {
  return useQuery({
    queryKey: ["ros", "hooks"],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("ros_hooks")
        .select("*")
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
      if (error) throw new Error(error.message)
      return data ?? []
    },
  })
}

export function useRosContentItems() {
  return useQuery({
    queryKey: ["ros", "content"],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("ros_content_items")
        .select("*")
        .is("deleted_at", null)
        .order("scheduled_for", { ascending: true, nullsFirst: false })
      if (error) throw new Error(error.message)
      return data ?? []
    },
  })
}

export function useRosContentMetrics() {
  return useQuery({
    queryKey: ["ros", "content-metrics"],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("ros_content_metrics")
        .select("*")
        .order("recorded_at", { ascending: false })
      if (error) throw new Error(error.message)
      return data ?? []
    },
  })
}

export function useRosTemplates() {
  return useQuery({
    queryKey: ["ros", "templates"],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("ros_templates")
        .select("*")
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
      if (error) throw new Error(error.message)
      return data ?? []
    },
  })
}

export function useSitePulse(days = 30) {
  return useQuery({
    queryKey: ["ros", "site-pulse", days],
    queryFn: async () => {
      const supabase = createClient()
      const { data, error } = await supabase.rpc("ros_get_site_pulse", { p_days: days })
      if (error) throw new Error(error.message)
      return data as unknown as SitePulseData
    },
    staleTime: 60_000,
  })
}
