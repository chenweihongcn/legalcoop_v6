package com.legalcoop.bootstrap;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.transaction.annotation.EnableTransactionManagement;

@SpringBootApplication
@ComponentScan(basePackages = {
    "com.legalcoop.bootstrap",
    "com.legalcoop.tenant",
    "com.legalcoop.persistence"
})
@MapperScan("com.legalcoop.persistence.mapper")
@EnableTransactionManagement
public class LegalCoopApplication {

    public static void main(String[] args) {
        SpringApplication.run(LegalCoopApplication.class, args);
    }
}
