export interface ReportLeadRow {
  id: string;
  status: string;
  source: string | null;
  created_at: string;
  amount_minor: number | null;
  converted_contact_id: string | null;
}

export interface ReportDealRow {
  id: string;
  stage_id: string;
  lead_id: string | null;
  amount_minor: number;
  created_at: string;
}
