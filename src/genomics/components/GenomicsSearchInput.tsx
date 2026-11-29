import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { MagnifyingGlass, X, ArrowRight, ArrowUpRight } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import type { SearchCategory } from "@/genomics/db/client";

export interface AutocompleteItem {
  id: string;
  category: "diseases" | "genes" | "variants" | "phenotypes" | "population_studies" | "publications";
  label: string;
  sublabel: string;
  badge?: string;
  url: string;
  has_bangladesh_evidence: boolean;
}

interface GenomicsSearchInputProps {
  initialQuery?: string | undefined;
  initialCategory?: SearchCategory | undefined;
  placeholder?: string | undefined;
  autoFocus?: boolean | undefined;
  compact?: boolean | undefined;
  showQuickChips?: boolean | undefined;
  onSearch?: ((query: string, category: SearchCategory) => void) | undefined;
  className?: string | undefined;
}

export function GenomicsSearchInput({
  initialQuery = "",
  initialCategory = "all",
  placeholder = "Search gene (e.g. HBB, ATP7B), disease, ClinVar VCV, cohort (e.g. Rangpur), or PMID...",
  autoFocus = false,
  compact = false,
  showQuickChips = true,
  onSearch,
  className = "",
}: GenomicsSearchInputProps) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<SearchCategory>(initialCategory);
  const [suggestions, setSuggestions] = useState<AutocompleteItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const userInteractedRef = useRef(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isLoading, setIsLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    setQuery(initialQuery);
    userInteractedRef.current = false;
    setIsOpen(false);
  }, [initialQuery]);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  // Debounced autocomplete query - only open suggestions if user actively typed and is focused
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setIsOpen(false);
      return;
    }

    let active = true;
    const timer = setTimeout(async () => {
      try {
        setIsLoading(true);
        const res = await fetch(
          `/api/genomics?action=autocomplete&q=${encodeURIComponent(trimmed)}&category=${category}&limit=8`
        );
        if (res.ok) {
          const data = await res.json();
          if (active) {
            setSuggestions(data.items || []);
            // ONLY open if user has actively interacted and the input is currently focused
            if (userInteractedRef.current && isFocused && (data.items || []).length > 0) {
              setIsOpen(true);
            }
            setActiveIndex(-1);
          }
        }
      } catch {
        // silent fail on network glitch
      } finally {
        if (active) setIsLoading(false);
      }
    }, 150);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, category, isFocused]);

  // Handle click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        userInteractedRef.current = false;
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = query.trim();
    if (!clean) return;

    userInteractedRef.current = false;
    setIsOpen(false);
    if (onSearch) {
      onSearch(clean, category);
    } else {
      navigate({
        to: "/genomics/search",
        search: { q: clean, category } as any,
      });
    }
  };

  const handleSelectSuggestion = (item: AutocompleteItem) => {
    userInteractedRef.current = false;
    setIsOpen(false);
    navigate({ to: item.url as any });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === "Enter") {
      if (activeIndex >= 0 && activeIndex < suggestions.length) {
        e.preventDefault();
        handleSelectSuggestion(suggestions[activeIndex]);
      } else {
        handleSubmit();
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  const handleQuickChip = (term: string, cat: SearchCategory) => {
    setQuery(term);
    setCategory(cat);
    setIsOpen(false);
    if (onSearch) {
      onSearch(term, cat);
    } else {
      navigate({
        to: "/genomics/search",
        search: { q: term, category: cat } as any,
      });
    }
  };

  const categoryLabels: Record<string, string> = {
    genes: "GENE",
    diseases: "DISEASE",
    variants: "VARIANT",
    population_studies: "POPULATION",
    publications: "LITERATURE",
    phenotypes: "PHENOTYPE",
  };

  return (
    <div ref={containerRef} className={cn("w-full relative", className)}>
      <form onSubmit={handleSubmit} className="relative">
        <div className="flex flex-col sm:flex-row items-stretch border border-border bg-paper rounded-[3px] focus-within:border-foreground transition-colors shadow-xs">
          {/* Category Dropdown */}
          <div className={cn(
            "border-b sm:border-b-0 sm:border-r border-border bg-mist/60 px-3 flex items-center shrink-0",
            compact ? "py-1.5" : "py-2"
          )}>
            <label htmlFor="genomics-category" className="sr-only">Category</label>
            <select
              id="genomics-category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as SearchCategory);
                userInteractedRef.current = false;
                setIsOpen(false);
              }}
              className="label-mono bg-transparent text-muted-foreground hover:text-foreground outline-none cursor-pointer text-[11px]"
            >
              <option value="all">ALL ENTITIES</option>
              <option value="diseases">DISEASES</option>
              <option value="genes">GENES</option>
              <option value="variants">VARIANTS</option>
              <option value="population_studies">POPULATIONS</option>
              <option value="phenotypes">PHENOTYPES</option>
              <option value="publications">LITERATURE</option>
            </select>
          </div>

          {/* Search Input Field */}
          <div className={cn(
            "flex-1 flex items-center px-4 relative",
            compact ? "py-2" : "py-3"
          )}>
            <MagnifyingGlass size={16} className="text-muted-foreground mr-3 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                userInteractedRef.current = true;
                setQuery(e.target.value);
              }}
              onFocus={() => {
                setIsFocused(true);
                if (userInteractedRef.current && suggestions.length > 0) {
                  setIsOpen(true);
                }
              }}
              onBlur={() => {
                setIsFocused(false);
              }}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              autoFocus={autoFocus}
              className="w-full font-mono text-[13px] placeholder:text-muted-foreground/60 text-foreground bg-transparent outline-none"
            />
            {isLoading && (
              <span className="text-[10px] label-mono text-muted-foreground animate-pulse mr-2">
                Searching...
              </span>
            )}
            {query && (
              <button
                type="button"
                onClick={() => {
                  userInteractedRef.current = false;
                  setQuery("");
                  setSuggestions([]);
                  setIsOpen(false);
                }}
                className="text-muted-foreground hover:text-foreground p-1 mr-2"
                title="Clear query"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Minimalist Search Button */}
          <button
            type="submit"
            className={cn(
              "label-mono bg-foreground hover:bg-foreground/90 text-background px-6 flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 text-[11px]",
              compact ? "py-2" : "py-3 sm:py-2"
            )}
          >
            <span>Search</span>
            <ArrowRight size={12} />
          </button>
        </div>
      </form>

      {/* Autocomplete Dropdown */}
      {isOpen && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 border border-border bg-paper rounded-[3px] shadow-lg overflow-hidden divide-y divide-border">
          <div className="bg-mist/80 px-3 py-1.5 text-[10px] label-mono text-muted-foreground flex items-center justify-between">
            <span>Authoritative Matches ({suggestions.length})</span>
            <span className="text-[9px]">Use ↑↓ arrows to navigate, Enter to select</span>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {suggestions.map((item, idx) => (
              <button
                key={`${item.category}-${item.id}`}
                type="button"
                onClick={() => handleSelectSuggestion(item)}
                onMouseEnter={() => setActiveIndex(idx)}
                className={cn(
                  "w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors",
                  idx === activeIndex ? "bg-mist/70" : "hover:bg-mist/40"
                )}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="label-mono text-[9px] uppercase px-1.5 py-0.5 rounded-[2px] bg-border/50 text-muted-foreground font-semibold">
                      {categoryLabels[item.category] || item.category}
                    </span>
                    <span className="font-mono text-xs font-semibold text-foreground truncate">
                      {item.label}
                    </span>
                    {item.has_bangladesh_evidence && (
                      <span className="label-mono text-[9px] text-emerald-700 bg-emerald-500/10 border border-emerald-500/30 px-1.5 py-0.2 rounded-[2px] inline-flex items-center gap-1 shrink-0 font-medium">
                        <span>🇧🇩</span>
                        <span>BD Evidence</span>
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-muted-foreground truncate font-sans mt-0.5">
                    {item.sublabel}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.badge && (
                    <span className="label-mono text-[10px] text-muted-foreground bg-mist border border-border px-1.5 py-0.5 rounded-[2px] hidden sm:inline">
                      {item.badge}
                    </span>
                  )}
                  <ArrowUpRight size={13} className="text-muted-foreground" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Recommended Quick Chips - Only shown if enabled and query is empty */}
      {showQuickChips && !query.trim() && (
        <div className="mt-3 flex items-center flex-wrap gap-2 text-[11px] font-mono text-muted-foreground">
          <span className="label-mono text-muted-foreground text-[10px]">Authoritative Targets:</span>
          <button
            type="button"
            onClick={() => handleQuickChip("Rangpur", "population_studies")}
            className="label-mono border border-emerald-600/30 px-2 py-0.5 rounded-[2px] bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 hover:border-emerald-600/60 transition-colors text-[10px] inline-flex items-center gap-1"
          >
            <span>🇧🇩</span>
            <span>Rangpur Cohort (27.1%)</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickChip("HBB", "genes")}
            className="label-mono border border-border px-2 py-0.5 rounded-[2px] bg-mist/50 hover:border-foreground/40 hover:text-foreground transition-colors text-[10px]"
          >
            Gene: HBB
          </button>
          <button
            type="button"
            onClick={() => handleQuickChip("Beta-thalassemia", "diseases")}
            className="label-mono border border-border px-2 py-0.5 rounded-[2px] bg-mist/50 hover:border-foreground/40 hover:text-foreground transition-colors text-[10px]"
          >
            Beta-thalassemia
          </button>
          <button
            type="button"
            onClick={() => handleQuickChip("Wilson Disease", "diseases")}
            className="label-mono border border-border px-2 py-0.5 rounded-[2px] bg-mist/50 hover:border-foreground/40 hover:text-foreground transition-colors text-[10px]"
          >
            Wilson Disease (BSMMU)
          </button>
          <button
            type="button"
            onClick={() => handleQuickChip("c.79G>A", "variants")}
            className="label-mono border border-border px-2 py-0.5 rounded-[2px] bg-mist/50 hover:border-foreground/40 hover:text-foreground transition-colors text-[10px]"
          >
            HBB c.79G&gt;A (HbE)
          </button>
          <button
            type="button"
            onClick={() => handleQuickChip("Noor", "publications")}
            className="label-mono border border-border px-2 py-0.5 rounded-[2px] bg-mist/50 hover:border-foreground/40 hover:text-foreground transition-colors text-[10px]"
          >
            Noor et al. (2020)
          </button>
        </div>
      )}
    </div>
  );
}
