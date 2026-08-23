import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormControl } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { UitlityLayoutService } from '../services/uitlity-layout.service';
import { SharedModule } from 'src/app/shared/shared.module';

@Component({
  selector: 'app-custom-logs',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatAutocompleteModule,
    SharedModule
  ],
  templateUrl: './custom-logs.component.html',
  styleUrl: './custom-logs.component.scss',
})
export class CustomLogsComponent implements OnInit {
  constructor(
    private router: Router,
    private uitlityService: UitlityLayoutService,
  ) { }

  requestIdControl = new FormControl('');
  requestIdList: string[] = [];
  selectedRequestId: string = '';
  isUserAuthorized?: boolean;

  showObservability = false;
  activeRequestId = '';
  expandedIndex: number | null = null;
  copiedField: string | null = null;
  cellDetailModal: { title: string; content: string } | null = null;
  isLoading = false;

  metrics = {
    spans: 0,
    agentCalls: 0,
    llmCalls: 0,
    errors: 0,
    totalTokens: 0,
    timeSec: 0,
    models: ''
  };

  spans: any[] = [];
  activeFilter: 'ALL' | 'AGENTS' | 'CA_ORCH' | 'ERRORS' | 'TOKENS' = 'ALL';

  selectedAgentNames = new Set<string>();
  filtersOpen = false;
  agentFilterSearch = '';
  durationUnit: 'MIN' | 'SEC' = 'SEC';
  durationBreakdownOpen = false;

  ngOnInit(): void {
    this.validateUser();
  }

  public onBackClick() {
    this.router.navigate(['web/templates']);
  }

  loadLogs(): void {
    const requestId = (this.requestIdControl.value || '').trim();
    if (!requestId) return;

    this.isLoading = true;
    this.activeRequestId = requestId;
    this.expandedIndex = null;
    this.cellDetailModal = null;
    this.spans = [];
    this.showObservability = false;
    this.selectedAgentNames = new Set();
    this.filtersOpen = false;
    this.agentFilterSearch = '';
    this.durationBreakdownOpen = false;
    this.activeFilter = 'ALL';

    this.uitlityService.getAgentRequestLogs(requestId).subscribe({
      next: (response: any) => {
        const rows = Array.isArray(response?.result?.logs) ? response.result.logs : [];
        this.mapRowsToUi(rows);
        this.showObservability = true;
        this.isLoading = false;
      },
      error: (error) => {
        this.isLoading = false;
        this.showObservability = false;
        console.log('Load Error', error);
      }
    });
  }

  private getCol(row: any, names: string[]): any {
    const keys = Object.keys(row || {});
    for (const name of names) {
      const found = keys.find(k => String(k).trim().toLowerCase() === name.toLowerCase());
      if (found !== undefined) return row[found];
    }
    return '';
  }

  private toNumber(value: any): number {
    const n = Number(value);
    return isNaN(n) ? 0 : n;
  }

  private toText(value: any): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value;
    try { return JSON.stringify(value, null, 2); } catch { return String(value); }
  }

  private parseMaybeJson(value: any): any {
    if (value === null || value === undefined) return null;
    if (typeof value === 'object') return value;
    if (typeof value !== 'string') return null;

    let text = value.trim();
    if (!text) return null;

    for (let i = 0; i < 3; i++) {
      try {
        const parsed = JSON.parse(text);
        if (typeof parsed === 'string') {
          text = parsed.trim();
          continue;
        }
        return parsed;
      } catch {
        break;
      }
    }
    return null;
  }

  private collectNumbersByKey(node: any, keyName: string, out: number[]): void {
    if (node === null || node === undefined) return;

    if (Array.isArray(node)) {
      node.forEach(item => this.collectNumbersByKey(item, keyName, out));
      return;
    }

    if (typeof node === 'object') {
      Object.keys(node).forEach((k) => {
        if (k.toLowerCase() === keyName.toLowerCase()) {
          const n = Number(node[k]);
          if (!isNaN(n)) out.push(n);
        }
        this.collectNumbersByKey(node[k], keyName, out);
      });
      return;
    }

    if (typeof node === 'string') {
      const nested = this.parseMaybeJson(node);
      if (nested) this.collectNumbersByKey(nested, keyName, out);
    }
  }

  private extractTokens(row: any): number {
    const direct = this.toNumber(this.getCol(row, ['LLMTokenTaken', 'LLMToken', 'TokenTaken', 'Tokens']));
    if (direct > 0) return direct;

    const values: number[] = [];
    this.collectNumbersByKey(row?.Payload, 'total_tokens', values);
    this.collectNumbersByKey(row?.Response, 'total_tokens', values);
    this.collectNumbersByKey(row?.Payload, 'TokenTaken', values);
    this.collectNumbersByKey(row?.Response, 'TokenTaken', values);

    return values.reduce((sum, n) => sum + n, 0);
  }

  private parseTimeMs(value: any): number {
    if (!value && value !== 0) return NaN;
    if (typeof value === 'number') return value;

    const text = String(value).trim();
    if (!text) return NaN;

    if (text.includes('T') || /\d{4}-\d{2}-\d{2}/.test(text)) {
      const asDate = Date.parse(text);
      return isNaN(asDate) ? NaN : asDate;
    }

    const cleaned = text.replace(/\s*UTC\s*/i, '').trim();
    const m = cleaned.match(/(\d{1,2}):(\d{2}):(\d{2})(\.\d+)?/);
    if (!m) return NaN;

    const hh = Number(m[1]);
    const mm = Number(m[2]);
    const ss = Number(m[3]);
    const ms = m[4] ? Number(m[4]) * 1000 : 0;
    return ((hh * 3600) + (mm * 60) + ss) * 1000 + ms;
  }

  private parseDurationToMs(value: any): number {
    if (value === null || value === undefined) return 0;
    if (typeof value === 'number') return Math.round(value > 1000 ? value : value * 1000);

    const text = String(value).trim().toLowerCase();
    const m = text.match(/(\d+):(\d{2}):(\d{2})/);
    if (m) {
      const hh = Number(m[1]);
      const mm = Number(m[2]);
      const ss = Number(m[3]);
      return ((hh * 3600) + (mm * 60) + ss) * 1000;
    }

    const sec = text.match(/(\d+(\.\d+)?)\s*second/);
    if (sec) return Math.round(Number(sec[1]) * 1000);

    return 0;
  }

  private extractTiming(row: any): {
    startMs: number;
    endMs: number;
    durationMs: number;
    startLabel: string;
    endLabel: string;
  } {
    const topStart = this.getCol(row, ['StartTime', 'DateOfUsageGMT']);
    const topEnd = this.getCol(row, ['EndTime']);

    let startMs = this.parseTimeMs(topStart);
    let endMs = this.parseTimeMs(topEnd);
    let durationMs = 0;

    const starts: number[] = [];
    const ends: number[] = [];
    const durations: number[] = [];
    const startLabels: string[] = [];
    const endLabels: string[] = [];

    const pushTime = (val: any, arr: number[], labels?: string[]) => {
      const ms = this.parseTimeMs(val);
      if (!isNaN(ms)) {
        arr.push(ms);
        if (labels) labels.push(String(val));
      }
    };

    const walk = (node: any) => {
      if (node === null || node === undefined) return;

      if (typeof node === 'string') {
        const startMatches = [...node.matchAll(/start_time["\\\s:]*["'](\d{1,2}:\d{2}:\d{2}(?:\.\d+)?)/gi)];
        startMatches.forEach(m => pushTime(m[1], starts, startLabels));

        const endMatches = [...node.matchAll(/end_time["\\\s:]*["'](\d{1,2}:\d{2}:\d{2}(?:\.\d+)?)/gi)];
        endMatches.forEach(m => pushTime(m[1], ends, endLabels));

        const durationMatches = [...node.matchAll(/duration["\\\s:]*["']([^"\\]+)/gi)];
        durationMatches.forEach(m => {
          const ms = this.parseDurationToMs(m[1]);
          if (ms > 0) durations.push(ms);
        });

        const nested = this.parseMaybeJson(node);
        if (nested && nested !== node) walk(nested);
        return;
      }

      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }

      if (typeof node === 'object') {
        Object.keys(node).forEach((k) => {
          const key = k.toLowerCase();
          const val = node[k];

          if (key === 'start_time' || key === 'starttime') pushTime(val, starts, startLabels);
          if (key === 'end_time' || key === 'endtime') pushTime(val, ends, endLabels);
          if (key === 'duration') {
            const ms = this.parseDurationToMs(val);
            if (ms > 0) durations.push(ms);
          }
          walk(val);
        });
      }
    };

    Object.keys(row || {}).forEach((key) => {
      const k = key.toLowerCase();
      if (k.startsWith('payload') || k.startsWith('response')) {
        walk(row[key]);
      }
    });

    if (starts.length) startMs = Math.min(...starts);
    if (ends.length) endMs = Math.max(...ends);

    if (durations.length) {
      durationMs = durations.reduce((a, b) => a + b, 0);
    } else if (!isNaN(startMs) && !isNaN(endMs) && endMs >= startMs) {
      durationMs = Math.round(endMs - startMs);
    } else {
      const totalTime = this.toNumber(this.getCol(row, ['TotalTimeTakenMinutes', 'TotalTime']));
      durationMs = totalTime > 20 ? Math.round(totalTime) : Math.round(totalTime * 60000);
    }

    return {
      startMs: (!isNaN(startMs) && startMs > 0) ? startMs : 0,
      endMs: (!isNaN(endMs) && endMs > 0) ? endMs : 0,
      durationMs: durationMs || 0,
      startLabel: startLabels[0] || String(topStart || ''),
      endLabel: endLabels[0] || String(topEnd || '')
    };
  }

  private normalizeAgentText(value: string): string {
    return String(value || '').toLowerCase().replace(/[_-]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  private isCaOrchestratorAgent(agentName: string): boolean {
    const name = this.normalizeAgentText(agentName);
    if (!name) return false;

    return (
      name.includes('ca orchestrator') ||
      name.includes('c orchestrator') ||
      name.includes('caorch') ||
      name.includes('ca orch') ||
      name.includes('c orch') ||
      /\bca\s*orch/.test(name) ||
      /\bc\s*orch/.test(name) ||
      (name.includes('orchestrator') && (name.includes('ca') || name.startsWith('c ')))
    );
  }

  private extractAgentNameFromPayload(row: any): string {
    const found: string[] = [];

    const walk = (node: any) => {
      if (node === null || node === undefined) return;

      if (typeof node === 'string') {
        const nested = this.parseMaybeJson(node);
        if (nested && nested !== node) {
          walk(nested);
        }
        return;
      }

      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }

      if (typeof node === 'object') {
        Object.keys(node).forEach((k) => {
          const key = k.toLowerCase();
          if (key === 'agentname' || key === 'agent_name' || key === 'agent') {
            const val = String(node[k] || '').trim();
            if (val) found.push(val);
          }
          walk(node[k]);
        });
      }
    };

    Object.keys(row || {}).forEach((key) => {
      const k = key.toLowerCase();
      if (k.startsWith('payload') || k.startsWith('response')) {
        walk(row[key]);
      }
    });

    return found.find(name => this.isCaOrchestratorAgent(name)) || found[0] || '';
  }

  private resolveAgentName(row: any, idx: number): string {
    const direct = String(
      this.getCol(row, ['AgentName', 'Agent', 'agent_name', 'StageName', 'Stage'])
      || ''
    ).trim();

    if (direct) return direct;

    const fromPayload = this.extractAgentNameFromPayload(row);
    if (fromPayload) return fromPayload;

    return `Row ${idx + 1}`;
  }

  private rowMentionsCaOrchestrator(row: any): boolean {
    const parts: string[] = [];

    const push = (value: any) => {
      if (value === null || value === undefined) return;
      if (typeof value === 'string') {
        parts.push(value);
        return;
      }
      try {
        parts.push(JSON.stringify(value));
      } catch {
        parts.push(String(value));
      }
    };

    [
      'AgentName', 'Agent', 'agent_name', 'StageName', 'Stage', 'AgentType', 'StepName'
    ].forEach((field) => push(this.getCol(row, [field])));

    Object.keys(row || {}).forEach((key) => {
      const k = key.toLowerCase();
      if (k.startsWith('payload') || k.startsWith('response')) {
        push(row[key]);
      }
    });

    const blob = this.normalizeAgentText(parts.join(' '));
    if (!blob) return false;

    return (
      blob.includes('ca orchestrator') ||
      blob.includes('c orchestrator') ||
      blob.includes('caorch') ||
      blob.includes('ca orch') ||
      blob.includes('c orch') ||
      /\bca\s*orch/.test(blob) ||
      /\bc\s*orch/.test(blob)
    );
  }

  private isCaOrchestratorRow(row: any, agentName: string): boolean {
    return this.isCaOrchestratorAgent(agentName) || this.rowMentionsCaOrchestrator(row);
  }

  private categorizeSpan(row: any, agentName: string, tokens: number): 'AGENT' | 'CA_ORCH' | 'LLM' {
    if (this.isCaOrchestratorRow(row, agentName)) {
      return 'CA_ORCH';
    }
    if (tokens > 0) {
      return 'LLM';
    }
    return 'AGENT';
  }

  private detectKind(row: any): 'LLM' | 'AGENT' {
    const tokens = this.extractTokens(row);
    return tokens > 0 ? 'LLM' : 'AGENT';
  }

  private extractGptModel(row: any): string {
    const top = String(this.getCol(row, ['GPTModel', 'GPTMode', 'Model']) || '').trim();

    const models: string[] = [];
    const walk = (node: any) => {
      if (node === null || node === undefined) return;
      if (typeof node === 'string') {
        const matches = [...node.matchAll(/llm_model["\\\s:]*["']([^"\\]+)/gi)];
        matches.forEach(m => {
          if (m[1]) models.push(m[1]);
        });
        const nested = this.parseMaybeJson(node);
        if (nested && nested !== node) walk(nested);
        return;
      }
      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }
      if (typeof node === 'object') {
        Object.keys(node).forEach((k) => {
          const key = k.toLowerCase();
          if (key === 'llm_model' || key === 'model' || key === 'gptmodel') {
            const val = String(node[k] || '').trim();
            if (val) models.push(val);
          }
          walk(node[k]);
        });
      }
    };

    Object.keys(row || {}).forEach((key) => {
      const k = key.toLowerCase();
      if (k.startsWith('payload') || k.startsWith('response')) {
        walk(row[key]);
      }
    });

    if (models.length) {
      return [...new Set(models)][0];
    }
    return top;
  }

  formatDuration(ms: number): string {
    const safe = Math.max(0, Math.round(ms || 0));
    if (safe < 1000) return `${safe} ms`;
    return `${(safe / 1000).toFixed(2)} s`;
  }

  formatDurationMin(ms: number): string {
    const safe = Math.max(0, ms || 0);
    const min = safe / 60000;
    return `${min.toFixed(2)} min`;
  }

  formatDurationByUnit(ms: number): string {
    return this.durationUnit === 'MIN'
      ? this.formatDurationMin(ms)
      : this.formatDuration(ms);
  }

  setDurationUnit(unit: 'MIN' | 'SEC', event?: Event): void {
    event?.stopPropagation();
    this.durationUnit = unit;
  }

  toggleFiltersPanel(event?: Event): void {
    event?.stopPropagation();
    this.filtersOpen = !this.filtersOpen;
    if (this.filtersOpen) {
      this.durationBreakdownOpen = false;
    }
  }

  closeFiltersPanel(): void {
    this.filtersOpen = false;
  }

  toggleDurationBreakdown(event?: Event): void {
    event?.stopPropagation();
    this.durationBreakdownOpen = !this.durationBreakdownOpen;
    if (this.durationBreakdownOpen) {
      this.filtersOpen = false;
      this.expandedIndex = null;
    }
  }

  closeDurationBreakdown(): void {
    this.durationBreakdownOpen = false;
  }

  get selectedIoSpan() {
    if (this.expandedIndex === null) return null;
    return (this.spans || []).find(s => s.index === this.expandedIndex) ?? null;
  }

  openIoModal(index: number, event?: Event): void {
    event?.stopPropagation();
    this.expandedIndex = index;
    this.durationBreakdownOpen = false;
    this.filtersOpen = false;
  }

  closeIoModal(): void {
    this.expandedIndex = null;
  }

  needsCellMore(value: any, maxLength = 28): boolean {
    const text = String(value ?? '').trim();
    return text.length > maxLength;
  }

  openCellDetailModal(title: string, content: any, event?: Event): void {
    event?.stopPropagation();
    this.cellDetailModal = {
      title,
      content: String(content ?? '').trim() || '-'
    };
    this.filtersOpen = false;
    this.durationBreakdownOpen = false;
  }

  closeCellDetailModal(): void {
    this.cellDetailModal = null;
  }

  get agentDurationBreakdown(): { name: string; count: number; durationMs: number }[] {
    const map = new Map<string, { count: number; durationMs: number }>();
    for (const s of this.spans || []) {
      const name = s.agentName || 'Unknown';
      const prev = map.get(name) || { count: 0, durationMs: 0 };
      prev.count += 1;
      prev.durationMs += (s.durationMs || 0);
      map.set(name, prev);
    }
    return [...map.entries()]
      .map(([name, v]) => ({ name, count: v.count, durationMs: v.durationMs }))
      .sort((a, b) => b.durationMs - a.durationMs);
  }

  get metricsDurationDisplay(): string {
    return this.formatDurationByUnit((this.metrics.timeSec || 0) * 1000);
  }

  get metricsDurationHover(): string {
    const ms = (this.metrics.timeSec || 0) * 1000;
    return this.durationUnit === 'MIN'
      ? `Seconds: ${this.formatDuration(ms)}`
      : `Minutes: ${this.formatDurationMin(ms)}`;
  }

  get hasActiveFilters(): boolean {
    return this.selectedAgentNames.size > 0 || this.durationUnit !== 'SEC';
  }

  private detectStatus(row: any): 'OK' | 'ERROR' {
    const response = row?.Response ?? row?.response ?? '';
    const text = typeof response === 'string' ? response : this.toText(response);
    const lower = text.toLowerCase();

    if (
      lower.includes('"status":"failed"') ||
      lower.includes('"status": "failed"') ||
      lower.includes('issuccess":false') ||
      lower.includes('"issuccess": false') ||
      lower.includes('"error"') ||
      lower.includes('error code:') ||
      lower.includes('"exception"') ||
      lower.includes('traceback')
    ) {
      return 'ERROR';
    }

    const statusCol = String(this.getCol(row, ['Status', 'status']) || '').toLowerCase();
    if (statusCol === 'failed' || statusCol === 'error') return 'ERROR';

    return 'OK';
  }

  private mapRowsToUi(rows: any[]): void {
    const safeRows = Array.isArray(rows) ? rows : [];
    const timings = safeRows.map(r => this.extractTiming(r));

    const mapped = safeRows.map((row, idx) => {
      const timing = timings[idx];
      const agentName = this.resolveAgentName(row, idx);
      const kind = this.detectKind(row);
      const tokens = row?.LLMTokenTaken || 0;
      const category = this.categorizeSpan(row, agentName, tokens);
      const status = this.detectStatus(row);
      const gptModel = row?.GPTModel || 'Gpt-4.1';

      let inputText = '';
      let outputText = '';
      Object.keys(row || {}).forEach((key) => {
        const k = String(key).toLowerCase();
        if (k.startsWith('payload')) {
          inputText += `${key}:\n${this.toText(row[key])}\n\n`;
        }
        if (k.startsWith('response')) {
          outputText += `${key}:\n${this.toText(row[key])}\n\n`;
        }
      });

      return {
        index: idx + 1,
        kind,
        category,
        agentName,
        startTime: timing.startLabel || '-',
        endTime: timing.endLabel || '-',
        durationMs: timing.durationMs,
        durationLabel: this.formatDuration(timing.durationMs),
        startMs: timing.startMs,
        endMs: timing.endMs,
        status,
        tokens,
        gptModel,
        inputText: inputText || '-',
        outputText: outputText || '-'
      };
    });

    this.spans = mapped;

    const startCandidates = mapped.map(s => s.startMs).filter((ms: number) => ms > 0);
    const endCandidates = mapped.map(s => s.endMs).filter((ms: number) => ms > 0);
    let overallMs = 0;
    if (startCandidates.length && endCandidates.length) {
      overallMs = Math.max(...endCandidates) - Math.min(...startCandidates);
    }
    if (overallMs <= 0) {
      overallMs = mapped.reduce((sum, s) => sum + (s.durationMs || 0), 0);
    }

    const models = mapped
      .map(s => s.gptModel)
      .filter((m: string) => !!m)
      .filter((m: string, i: number, arr: string[]) => arr.indexOf(m) === i);

    this.metrics = {
      spans: mapped.length,
      agentCalls: mapped.filter(s => s.category === 'AGENT').length,
      llmCalls: mapped.filter(s => s.category === 'CA_ORCH').length,
      errors: mapped.filter(s => s.status === 'ERROR').length,
      totalTokens: mapped.reduce((sum, s) => sum + (s.tokens || 0), 0),
      timeSec: Number((Math.max(0, overallMs) / 1000).toFixed(2)),
      models: models.join(', ')
    };

    this.activeFilter = 'ALL';
    this.selectedAgentNames = new Set();
    this.filtersOpen = false;
    this.agentFilterSearch = '';
    this.durationBreakdownOpen = false;
    this.durationUnit = 'SEC';
  }

  private getErrorMessage(span: any): string {
    const text = String(span?.outputText || '').trim();
    if (!text || text === '-') {
      return 'Error details in output';
    }

    const nested = this.parseMaybeJson(text);
    const fromObj = this.findErrorText(nested);
    if (fromObj) {
      return fromObj;
    }

    const patterns = [
      /"error"\s*:\s*"((?:\\.|[^"\\])*)"/i,
      /'error'\s*:\s*'((?:\\.|[^'\\])*)'/i,
      /Error code:\s*([^\n\r]+)/i,
      /"message"\s*:\s*"((?:\\.|[^"\\])*)"/i
    ];

    for (const p of patterns) {
      const m = text.match(p);
      if (m?.[1]) {
        return m[1]
          .replace(/\\"/g, '"')
          .replace(/\\'/g, "'")
          .replace(/\\n/g, ' ')
          .trim();
      }
    }

    return text;
  }

  private findErrorText(node: any): string {
    if (!node) return '';

    if (typeof node === 'string') {
      const nested = this.parseMaybeJson(node);
      if (nested && nested !== node) {
        return this.findErrorText(nested);
      }
      if (/error code:|"error"|exception|traceback/i.test(node)) {
        return node.trim();
      }
      return '';
    }

    if (Array.isArray(node)) {
      for (const item of node) {
        const found = this.findErrorText(item);
        if (found) return found;
      }
      return '';
    }

    if (typeof node === 'object') {
      for (const key of Object.keys(node)) {
        const k = key.toLowerCase();
        if (k === 'error' || k === 'message' || k === 'exception') {
          const val = node[key];
          if (typeof val === 'string' && val.trim()) {
            return val.trim();
          }
          const nested = this.findErrorText(val);
          if (nested) return nested;
        }
      }
      for (const key of Object.keys(node)) {
        const found = this.findErrorText(node[key]);
        if (found) return found;
      }
    }

    return '';
  }

  private filterSpansByMetric(rows: any[]): any[] {
    switch (this.activeFilter) {
      case 'AGENTS':
        return rows.filter(s => s.category === 'AGENT');
      case 'CA_ORCH':
        return rows.filter(s => s.category === 'CA_ORCH');
      case 'ERRORS':
        return rows.filter(s => s.status === 'ERROR');
      case 'TOKENS':
        return rows.filter(s => (s.tokens || 0) > 0);
      default:
        return rows;
    }
  }

  get uniqueAgentNames(): string[] {
    const rows = this.filterSpansByMetric(this.spans || []);
    return [...new Set(rows.map(s => s.agentName).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
  }

  get filteredAgentNameOptions(): string[] {
    const q = this.agentFilterSearch.trim().toLowerCase();
    if (!q) return this.uniqueAgentNames;
    return this.uniqueAgentNames.filter(n => n.toLowerCase().includes(q));
  }

  get hasAgentNameFilter(): boolean {
    return this.selectedAgentNames.size > 0;
  }

  isAgentSelected(name: string): boolean {
    return this.selectedAgentNames.has(name);
  }

  toggleAgentName(name: string, event?: Event): void {
    event?.stopPropagation();
    if (this.selectedAgentNames.has(name)) {
      this.selectedAgentNames.delete(name);
    } else {
      this.selectedAgentNames.add(name);
    }
    this.selectedAgentNames = new Set(this.selectedAgentNames);
  }

  selectAllAgents(): void {
    this.selectedAgentNames = new Set(this.filteredAgentNameOptions);
  }

  clearAgentNameFilter(event?: Event): void {
    event?.stopPropagation();
    this.selectedAgentNames = new Set();
  }

  clearAllFilters(event?: Event): void {
    event?.stopPropagation();
    this.selectedAgentNames = new Set();
    this.durationUnit = 'SEC';
    this.agentFilterSearch = '';
  }

  get visibleSpans() {
    let rows = this.filterSpansByMetric(this.spans || []);
    if (this.selectedAgentNames.size > 0) {
      rows = rows.filter(r => this.selectedAgentNames.has(r.agentName));
    }
    return rows;
  }

  get errorSummary(): any[] {
    return (this.spans || [])
      .filter(s => s.status === 'ERROR')
      .map(s => ({
        index: s.index,
        name: s.agentName,
        message: this.getErrorMessage(s)
      }));
  }

  setFilter(filter: 'ALL' | 'AGENTS' | 'CA_ORCH' | 'ERRORS' | 'TOKENS'): void {
    if (filter === 'ERRORS' && (this.metrics?.errors || 0) <= 0) return;
    if (filter === 'AGENTS' && (this.metrics?.agentCalls || 0) <= 0) return;
    if (filter === 'CA_ORCH' && (this.metrics?.llmCalls || 0) <= 0) return;
    if (filter === 'TOKENS' && (this.metrics?.totalTokens || 0) <= 0) return;

    this.durationBreakdownOpen = false;

    this.activeFilter = this.activeFilter === filter && filter !== 'ALL' ? 'ALL' : filter;
    this.expandedIndex = null;
    this.cellDetailModal = null;

    const validAgentNames = new Set(this.uniqueAgentNames);
    this.selectedAgentNames = new Set(
      [...this.selectedAgentNames].filter(name => validAgentNames.has(name))
    );
  }

  copyToClipboard(text: string, field: string, event?: Event): void {
    event?.stopPropagation();
    navigator.clipboard.writeText(text).then(() => {
      this.copiedField = field;
      setTimeout(() => (this.copiedField = null), 1500);
    }).catch(() => {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      this.copiedField = field;
      setTimeout(() => (this.copiedField = null), 1500);
    });
  }

  downloadLogs(): void {
    const requestId = this.requestIdControl.value;

    if (!requestId) {
      return;
    }

    this.uitlityService
      .downloadLogsExcel(requestId)
      .subscribe({
        next: (response: Blob) => {
          const blob = new Blob([
            response
          ], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          });

          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `AgentLogs_${requestId}.xlsx`;
          a.click();
          window.URL.revokeObjectURL(url);
        },
        error: (error) => {
          console.log('Download Error', error);
        }
      });
  }

  validateUser() {
    this.uitlityService.getARCCopilotUIUsers({}).subscribe(
      {
        next: (res: any) => {
          this.isUserAuthorized = res;
          if (this.isUserAuthorized) {
          }
        },
        error: (err: any) => {
          console.log('Error: ' + err.message);
        }
      }
    );
  }
}
