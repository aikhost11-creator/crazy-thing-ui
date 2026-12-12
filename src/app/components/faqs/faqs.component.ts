import { Component, OnInit } from '@angular/core';
import { FaqService } from '../../shared/services/faq.service';

interface FaqTopic {
    id: number;
    name: string;
    faqs: { id: number; question: string; answer: string }[];
}

@Component({
    selector: 'app-faqs',
    standalone: false,
    templateUrl: './faqs.component.html',
    styleUrl: './faqs.component.scss'
})
export class FaqsComponent implements OnInit {
    topics: FaqTopic[] = [];
    visibleTopics: FaqTopic[] = [];
    config: { bannerImage?: string; pageTitle?: string; pageSubtitle?: string } | null = null;
    query = '';
    isLoading = true;
    loadFailed = false;

    constructor(private faqService: FaqService) {}

    ngOnInit(): void {
        this.faqService.getConfig().subscribe({
            next: response => { this.config = response.data; },
            error: () => { /* The page has a built-in heading and background. */ },
        });
        this.loadTopics();
    }

    loadTopics(): void {
        this.isLoading = true;
        this.loadFailed = false;
        this.faqService.getPublic().subscribe({
            next: response => {
                this.topics = (response.data ?? []).filter((topic: FaqTopic) => topic.faqs?.length);
                this.updateQuery(this.query);
                this.isLoading = false;
            },
            error: () => {
                this.loadFailed = true;
                this.isLoading = false;
            },
        });
    }

    updateQuery(query: string): void {
        this.query = query;
        const term = query.trim().toLowerCase();
        this.visibleTopics = term ? this.topics.map(topic => ({
            ...topic,
            faqs: topic.name.toLowerCase().includes(term) ? topic.faqs : topic.faqs.filter(
                faq => (faq.question + ' ' + faq.answer).toLowerCase().includes(term),
            ),
        })).filter(topic => topic.faqs.length) : this.topics;
    }
}
