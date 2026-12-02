"""Tests for extended AST symbol extractors (Rust, Java, C#, Ruby, PHP).

Validates ARCH-02 remediation in app/services/ast_parser.py.
"""

from app.services.ast_parser import analyze


class TestExtendedASTExtractors:
    """Verify function, class, and import extraction across newly added languages."""

    def test_rust_symbol_extraction(self):
        rust_code = """
        use std::collections::HashMap;
        use std::sync::Arc;

        pub struct UserRegistry {
            count: usize,
        }

        pub enum Status {
            Active,
            Inactive,
        }

        pub async fn register_user(name: &str, age: u32) -> Result<bool, String> {
            Ok(true)
        }

        fn internal_helper() {}
        """
        analysis = analyze(rust_code, "rust")
        assert not analysis.has_parse_errors
        fn_names = {f.name for f in analysis.functions}
        assert "register_user" in fn_names
        assert "internal_helper" in fn_names
        class_names = {c.name for c in analysis.classes}
        assert "UserRegistry" in class_names
        assert "Status" in class_names
        assert len(analysis.imports) >= 2

    def test_java_symbol_extraction(self):
        java_code = """
        package com.anuvaad.demo;

        import java.util.List;
        import java.util.Map;

        public class OrderService {
            public void processOrder(String orderId, int quantity) {
                System.out.println(orderId);
            }

            private boolean isValid() {
                return true;
            }
        }
        """
        analysis = analyze(java_code, "java")
        assert not analysis.has_parse_errors
        fn_names = {f.name for f in analysis.functions}
        assert "processOrder" in fn_names
        assert "isValid" in fn_names
        class_names = {c.name for c in analysis.classes}
        assert "OrderService" in class_names
        assert len(analysis.imports) >= 2

    def test_csharp_symbol_extraction(self):
        csharp_code = """
        using System;
        using System.Collections.Generic;

        namespace Anuvaad.Core {
            public class PaymentProcessor {
                public bool ExecuteTransaction(string txId, decimal amount) {
                    return true;
                }
            }
        }
        """
        analysis = analyze(csharp_code, "csharp")
        assert not analysis.has_parse_errors
        fn_names = {f.name for f in analysis.functions}
        assert "ExecuteTransaction" in fn_names
        class_names = {c.name for c in analysis.classes}
        assert "PaymentProcessor" in class_names
        assert len(analysis.imports) >= 2

    def test_ruby_symbol_extraction(self):
        ruby_code = """
        require 'json'
        require_relative 'config'

        class ReportGenerator
            def generate_summary(start_date, end_date)
                puts "Generating"
            end
        end
        """
        analysis = analyze(ruby_code, "ruby")
        assert not analysis.has_parse_errors
        fn_names = {f.name for f in analysis.functions}
        assert "generate_summary" in fn_names
        class_names = {c.name for c in analysis.classes}
        assert "ReportGenerator" in class_names
        assert len(analysis.imports) >= 2

    def test_php_symbol_extraction(self):
        php_code = """<?php
        namespace App\\Services;

        use App\\Models\\User;

        class AuthService {
            public function authenticate($username, $password) {
                return true;
            }
        }
        """
        analysis = analyze(php_code, "php")
        assert not analysis.has_parse_errors
        fn_names = {f.name for f in analysis.functions}
        assert "authenticate" in fn_names
        class_names = {c.name for c in analysis.classes}
        assert "AuthService" in class_names
        assert len(analysis.imports) >= 1
